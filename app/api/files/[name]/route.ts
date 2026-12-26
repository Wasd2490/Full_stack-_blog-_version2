import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'

/**
 * 上传文件的读取入口。
 *
 * 为什么不能直接访问 /uploads/xxx：
 * `next start`（生产模式）只 serve 构建时已知的 public 文件，运行时写进去的新文件
 * 会 404——文件其实在磁盘上，用户却看到头像/视频裂开。这里显式从磁盘读取，
 * 并通过 next.config 的 rewrite 让历史 /uploads/xxx 地址也能继续工作。
 *
 * 视频必须支持 Range 且按需流式读取：浏览器的 <video> 会分段请求，
 * 早期实现每次 readFile 整个 20MB 文件，4K 视频会反复读几十次，造成卡顿甚至加载失败。
 */
export const runtime = 'nodejs'

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
}

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  // 文件名白名单：上传侧只生成 时间戳-随机串.扩展名，杜绝目录穿越
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name) || name.includes('..')) {
    return new Response('Not found', { status: 404 })
  }

  const file = path.join(process.cwd(), 'public', 'uploads', name)
  let size: number
  try {
    const info = await stat(file)
    if (!info.isFile()) return new Response('Not found', { status: 404 })
    size = info.size
  } catch {
    return new Response('Not found', { status: 404 })
  }

  const ext = path.extname(name).toLowerCase()
  const contentType = MIME[ext] || 'application/octet-stream'
  // 媒体分片不进浏览器 HTTP 缓存：文件名唯一无需强缓存，避免旧分片在刷新后复用导致播放异常
  const baseHeaders = { 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes', 'Content-Type': contentType }
  const stream = (start?: number, end?: number) =>
    Readable.toWeb(createReadStream(file, start === undefined ? {} : { start, end })) as ReadableStream<Uint8Array>

  // 视频拖动进度条 / 分段加载都依赖 206 部分响应
  const range = req.headers.get('range')
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    if (m) {
      const start = m[1] ? Math.min(Number(m[1]), Math.max(0, size - 1)) : 0
      const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
      if (end >= start) {
        const length = end - start + 1
        return new Response(stream(start, end), {
          status: 206,
          headers: {
            ...baseHeaders,
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Content-Length': String(length),
          },
        })
      }
    }
  }

  return new Response(stream(), {
    headers: { ...baseHeaders, 'Content-Length': String(size) },
  })
}
