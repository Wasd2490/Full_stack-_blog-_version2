# characteristic·博客 V2.6.5 工程复盘：Next.js 16 全栈博客的迭代、Bug 根因分析与修复实践

> **版本锚点**：本文所有代码、配置、版本号与验证数据均取自 `my_blog_V2.6.5_src_full_20261225` 快照（`package.json` → `"version": "2.6.5"`，2026-12-25）。  
> **技术栈基线**：Next.js 16.4.3（App Router）+ React 19.3.1 + TypeScript strict + Prisma 6.19.3 + PostgreSQL 17 + Tailwind CSS 4 + jose 6。  
> **阅读路径**：第 1～2 节看架构与迭代全貌；第 3 节是 4 个代表性 Bug 的完整证据链（重点）；第 4～5 节看 UI 改版、工程化交付与验证矩阵；第 6 节列出已知取舍，避免照搬踩坑。  
> **配图说明**：文中 9 张实拍图取自 V2.6.5 真实运行环境，保存在同目录 `screenshots/` 并以相对路径引用；发布到 CSDN 时上传至 CSDN 图床并替换链接即可（图床 Referer 防盗链恰是第 3.1 节的主题）。

---

## 1. 项目背景、版本锚点与架构演进

### 1.1 为什么要从 V1 重写

`characteristic·博客`（作者署名「谁暖了冬季」）最初是 V1 的 Flask 单体 + SQLite + 原生 HTML 客户端渲染。运行一段时间后，三个结构性短板暴露出来：

| 维度 | V1（Flask + SQLite） | V2（Next.js 全栈） |
|---|---|---|
| SEO | 客户端渲染，搜索引擎几乎抓不到正文 | App Router 的 SSR / SSG / ISR，配合 JSON-LD、RSS、Sitemap |
| 检索 | 无全文搜索 | `tsvector` + `ts_rank` + `ts_headline`，中文用 `ILIKE` / `pg_trgm` 兜底 |
| 互动 | 评论/点赞/专栏能力薄弱 | 3 层嵌套评论、点赞收藏去重、专栏审核状态机、动态与相册 |
| 数据演进 | SQLite 文件 | Prisma 6 + PostgreSQL 17，迁移 SQL 版本化 |
| 迁移策略 | — | 绞杀者模式：`export:v1` → `migrate deploy` → 幂等 `import:v1`，`legacy/` 保留原件可回滚 |

V1 原始代码没有直接丢弃，而是完整保留在 `legacy/` 目录，数据库用 `legacyId` 字段做溯源，导入脚本可重复执行而不产生脏数据。这种「可回滚的升级」比一次性推翻重写更适合个人站点。

![首页深色主题与统一设计系统实拍](./screenshots/01-home-dark.png)

*图 1：V2.6.5 首页实拍——深色优先主题、统一强调色、SVG 图标与右下角音乐播放器；对应第 4.1 节设计系统改版。*

### 1.2 依赖基线（来自快照 `package.json`）

```json
{
  "name": "my-blog-v2",
  "version": "2.6.5",
  "dependencies": {
    "@prisma/client": "6.19.3",
    "highlight.js": "^11.11.1",
    "jose": "^6.1.0",
    "next": "16.4.3",
    "pinyin-pro": "^3.29.5",
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "react-markdown": "^10.1.0",
    "rehype-highlight": "^7.0.2",
    "rehype-slug": "^6.0.0",
    "remark-gfm": "^4.0.1"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4.3.3",
    "prisma": "6.19.3",
    "tailwindcss": "^4.3.3",
    "typescript": "^5.9.3"
  }
}
```

这里有两个刻意锁死的点：`next` / `react` / `react-dom` / `@prisma/client` 用精确版本，避免 `npm ci` 或依赖重装后行为漂移；认证选 `jose` 自建 JWT 会话 + httpOnly Cookie，而不是当时仍处于 beta 阶段的 `next-auth`，减少上游 breaking change 的风险。

### 1.3 核心目录与职责

```text
app/
  page.tsx                    首页（ISR 60s）
  blog/page.tsx               文章列表（最新/最热 + 分页）
  blog/[slug]/page.tsx        文章详情（SSG + ISR、JSON-LD、目录、上下篇）
  search/                     全文搜索（Server Component + URL 驱动）
  settings/                   个人设置（头像、昵称、简介）
  login/                      登录注册（含 OAuth 错误码映射）
  admin/                      管理后台（layout 级鉴权 + Server Action 二次校验）
  api/files/[name]/route.ts   上传文件读取入口（Range 流式，2.6.2/2.6.3 核心）
  api/auth/github/             GitHub OAuth 发起与回调（2.6.1 核心）
components/
  MarkdownView.tsx            正文渲染（2.6.5 外链图片 referrerPolicy 核心）
  PostEditor.tsx              后台编辑器与预览
  LoginForm.tsx / MusicPlayer.tsx / SiteHeader.tsx
lib/
  search.ts                   全文检索与高亮安全
  utils.ts                    slugify / parsePage / safeNextPath 等边界收敛
  auth.ts / db.ts / actions.ts
prisma/schema.prisma          数据模型
prisma/migrations/            版本化迁移（只用 migrate deploy，禁用 db push）
public/sw.js                  Service Worker（当前 v4）
scripts/init-env.mjs          .env 安全初始化（2.6.4 新增）
```

### 1.4 迭代时间线

| 版本 | 日期 | 关键变化 |
|---|---|---|
| `1.3.2` | 2026-10-29 | V1 末版，GitHub OAuth 回调修复，代码留存 `legacy/` |
| `2.0.0` | 2026-10-30 | 全栈重写：SSR/SEO、全文搜索、多级互动、专栏体系、后台 |
| `2.0.1` | 2026-10-30 | 头像 preload 告警修复、SW 升版、中文 slug 改拼音、恢复 SSG |
| `2.0.2` | 2026-10-31 | 修复搜索页 500（不再依赖生成列）、新增 `npm run smoke` |
| `2.5.0`～`2.5.3` | 2026-10-31 | 视觉改版、专栏审核、个人设置、全站站名统一、播放器重做与自动连播修复 |
| `2.6.0` | 2026-12-17 | 10+ 项 Bug 修复 + 深色优先 UI 专业化改版 |
| `2.6.1` | 2026-12-17 | GitHub 登录链路修复与 CSRF 防护 |
| `2.6.2` | 2026-12-17 | 头像上传后 404 修复，新增 `/api/files/[name]` |
| `2.6.3` | 2026-12-17 | Range 流式读取、SW v4、视频加载属性优化 |
| `2.6.4` | 2026-12-17 | 解压包一键启动失败修复、`.env` 自动生成 |
| `2.6.5` | 2026-12-25 | CSDN 图床 Referer 防盗链导致文章图片不显示，统一 `referrerPolicy="no-referrer"` |

可以看出，`2.6.x` 这一轮不是「加功能」，而是围绕**真实用户使用链路**（登录 → 写文章 → 传头图/视频 → 发布 → 阅读 → 打包换机启动）做闭环排障，每一版都对应一个可复现的故障现象。

---

## 2. 2.6.0～2.6.5 关键更新总览

### 2.1 版本级变更与验证口径

| 版本 | 问题 / 更新 | 主要影响文件 | 验证口径 |
|---|---|---|---|
| `2.6.5` | 文章外链图片被 CSDN 图床 403 拒绝 | `components/MarkdownView.tsx`、`components/PostEditor.tsx` | 真实 Edge 滚动加载，15/15 张图片成功、0 破损 |
| `2.6.4` | `npx` 绕过 lock 拉新版导致 SWC 损坏、缺 `.env` | `start.bat`、`dev.bat`、`scripts/init-env.mjs`、`STARTUP.md` | 全新无 `node_modules` 目录跑通 `npm ci` → 构建 |
| `2.6.3` | 视频分段加载卡顿、SW 复用坏缓存 | `app/api/files/[name]/route.ts`、`public/sw.js`、`app/moments/page.tsx` | Range 206 + `Content-Range` 正确；4K 视频可播 |
| `2.6.2` | 运行时上传文件生产模式 404 | `app/api/files/[name]/route.ts`、`app/api/upload/route.ts`、`next.config.ts` | 新地址与历史 `/uploads/*` 均返回 200 `image/png` |
| `2.6.1` | GitHub OAuth 回调路径错误、500 JSON、无 CSRF | `app/api/auth/github/**`、`components/LoginForm.tsx`、`.env.example` | 错误码映射与 `state` 校验；邮箱登录回归通过 |
| `2.6.0` | 安全 / 参数健壮性 / 数据一致性 / UI 设计系统 | `lib/search.ts`、`lib/utils.ts`、`app/globals.css` 等 | `tsc --noEmit`、`next build --webpack`、页面回归 |

### 2.2 `2.6.0` 集中修复清单

按问题性质分成四类，便于对照自己项目做自查：

| 类别 | 问题 | 修复思路 |
|---|---|---|
| 安全 | 搜索结果存储型 XSS：`ts_headline` 返回正文原片段却直接 `dangerouslySetInnerHTML` | 先整体 HTML 转义，再只还原 `<mark>` 高亮标记 |
| 安全 | 开放重定向：`/login?next=//evil.com` 可跳出本站 | `safeNextPath()` 只接受单个 `/` 开头的站内路径 |
| 健壮性 | `?page=abc` → `NaN` 传入 Prisma `skip` / SQL `OFFSET` 直接 500 | `parsePage()` 统一收敛为正整数并设上限 |
| 健壮性 | 后台 `?status=FOO`、`?category=abc` 直接进 `where` 触发 500 | 枚举白名单 + 正整数 ID 校验 |
| 一致性 | 设置缓存不失效：`updateSettingAction` 绕过 `setSetting` 直接写库，进程内 30s 缓存不更新 | 统一走 `setSetting` 并限制配置键白名单 |
| 一致性 | 删除未通过审核的评论仍递减 `commentCount`，计数可能变负 | 只在真实删除已计数评论时递减，允许幂等删除 |
| 一致性 | 已发布专栏可被重新提交审核打回 `PENDING`；管理端 `status` 无校验 | 严格 `DRAFT → PENDING` 流转 + 状态白名单 + `revalidate` |
| 一致性 | 已发布文章改草稿再发布，`publishedAt` 被重置为今天 | 保留首发时间；改 slug 时让旧地址 ISR 失效 |
| 交互 | 中文专栏标题生成空 slug（`-时间戳`） | 全站统一拼音 `slugify()` |
| 交互 | 音乐播放器 `loadTrack` 在 React 更新 `<audio src>` 前调用 `load()/play()`，自动连播失效 | 由 `currentTrack` 的 effect 驱动加载，并用 `play/pause` 事件同步 UI |

---

## 3. 核心 Bug 深度复盘与代码实践

这一节挑 4 个最有代表性的问题，按「现象 → 复现证据 → 根因 → 代码 → 验证 → 边界」展开。所有代码均来自 `2.6.5` 快照原文。

### 3.1 文章外链图片只显示「在这里插入图片描述」（2.6.5）

#### 现象与复现证据

文章在 CSDN 上能正常显示，复制到本站后正文图片全部变成 alt 文字「在这里插入图片描述」。图片外链形如 `https://i-blog.csdnimg.cn/direct/...`。用同一张图片地址做 Referer 对照测试，结果非常明确：

| 请求 Referer | HTTP 状态 | 响应 | 结论 |
|---|---|---|---|
| 无 Referer | `200 OK` | 999148 字节 PNG | 图床本身可用 |
| `http://localhost:3005/...`（本站） | `403 Forbidden` | 拒绝 | 防盗链命中 |
| `https://blog.csdn.net/` | `200 OK` | 正常 | 白名单 Referer 放行 |

#### 根因

浏览器加载 `<img>` 时会自动附带当前页面作为 `Referer`。本站域名不在 CSDN 图床白名单内，于是返回 403，`<img>` 触发 `onerror`，页面回退显示 `alt` 文本。这不是 Markdown 解析失败，也不是文章正文数据坏了。

#### 方案取舍

常见做法有三种：① 改数据库正文把图片全部转存到本地；② 加一层服务端图片代理；③ 前端声明不发送 Referer。前两种要动数据或增加带宽/服务端复杂度，而且用户后续继续从 CSDN 粘贴文章还会复发；本案选择③，一处渲染逻辑解决所有历史与未来文章。

#### 代码实现

`components/MarkdownView.tsx`：

```tsx
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { rehypeHeadingIds } from '@/lib/toc'
import { ArticleEnhancer } from './ArticleEnhancer'

export function MarkdownView({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHeadingIds, [rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={{
          img({ src, alt, ...rest }) {
            const s = typeof src === 'string' ? src : ''
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s}
                alt={alt || ''}
                loading="lazy"
                decoding="async"
                // CSDN 等图床有 Referer 防盗链：带本站 Referer 会返回 403，
                // 不带 Referer 才能正常加载（已实测 i-blog.csdnimg.cn）
                referrerPolicy="no-referrer"
                className="rounded-lg shadow-sm my-4 max-w-full h-auto"
                {...rest}
              />
            )
          },
          a({ href, children, ...rest }) {
            const h = typeof href === 'string' ? href : ''
            const external = /^https?:\/\//.test(h)
            return (
              <a
                href={h}
                target={external ? '_blank' : undefined}
                rel={external ? 'noopener noreferrer nofollow' : undefined}
                {...rest}
              >
                {children}
              </a>
            )
          },
          table({ children, ...rest }) {
            return (
              <div className="table-wrap">
                <table {...rest}>{children}</table>
              </div>
            )
          },
        }}
      >
        {content}
      </Markdown>
      <ArticleEnhancer />
    </div>
  )
}
```

后台预览 `components/PostEditor.tsx` 同步加同样的 `img` 自定义渲染与 `referrerPolicy="no-referrer"`，保证「编辑器里看到的」和「文章页看到的」一致：

```tsx
img({ src, alt, ...rest }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={typeof src === 'string' ? src : ''}
      alt={alt || ''}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="rounded-lg shadow-sm my-4 max-w-full h-auto"
      {...rest}
    />
  )
}
```

![后台编辑器预览区外链图片正常显示](./screenshots/06-admin-editor.png)

*图 2：后台 `/admin/posts/new` 切换到「预览」模式实拍——在编辑器中输入 CSDN 图床链接后，预览区与文章页同样正常渲染（实测 2 张预览图 `referrerPolicy="no-referrer"` 且加载成功）。*

**输入 → 处理 → 输出 → 验证**：输入是 Markdown 正文中的 `![](https://i-blog.csdnimg.cn/...)`；处理是 `react-markdown` 把 `img` 节点交给自定义渲染器并补 `referrerPolicy`；输出是带 `referrerPolicy="no-referrer"` 的 `<img>` HTML。用 Edge 真实浏览器滚动加载整篇文章（触发 `loading="lazy"` 图片逐个加载），**15 张图片 15/15 加载成功**（1462×907 原图），0 张破损（15 个外链逐一 HEAD 请求均返回 `200 OK`）；同时确认正文里的 `assets/*.png` 只出现在代码块示例中，不是实际渲染节点。

![文章页 CSDN 外链图片正常渲染](./screenshots/02-csdn-article-images.png)

*图 3：文章详情页实拍——正文中的 CSDN 图床图片正常显示，不再是 alt 文字「在这里插入图片描述」；右侧目录与正文排版同属 2.6.0 设计系统。*

> **适用边界**：该方案依赖外链图床长期可用，且只解决「Referer 防盗链」这一类 403；若图床下线或需要完全自包含部署，仍应把图片下载到 `public/uploads/`（生产环境走下一节的 `/api/files/`）并批量改写正文 URL。另需留意 `next.config.ts` 的全局响应头 `Referrer-Policy: strict-origin-when-cross-origin` 是文档级策略，元素级 `referrerPolicy` 优先级更高，二者不冲突。

### 3.2 头像上传不显示、动态视频刷新后看不了（2.6.2 + 2.6.3）

#### 现象与根因

两个看似无关的问题，根子在同一个地方：上传接口把文件写入 `public/uploads/`，但 `next start`（生产模式）**只 serve 构建期扫描到的 public 文件**，运行时新增的文件访问一律 404。于是出现「磁盘上明明有图，页面却是裂图」。

视频问题还叠了第二层原因：初版 `/api/files/[name]` 每次 Range 请求都 `readFile` 整个 20MB 文件到内存。浏览器播放 4K 视频会分段发几十次 Range 请求，反复读整文件导致缓冲极慢甚至卡住；同时 Service Worker v3 可能缓存了失败/不完整的媒体响应，刷新后复用坏缓存。

#### 代码实现：安全白名单 + 流式 Range

`app/api/files/[name]/route.ts`：

```ts
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'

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
```

**关键点拆解**：

1. `runtime = 'nodejs'`：需要 `node:fs` 流式读取，不能跑在 Edge Runtime。
2. 文件名白名单 `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$` + `!name.includes('..')`：上传侧只生成「时间戳-随机串.扩展名」，读取侧再做一道校验，防止 `../` 目录穿越，这是自己实现文件读取接口时必须补的安全边界。
3. `stat()` 而非 `readFile()`：先拿文件元信息，内存占用与文件大小解耦；`Accept-Ranges: bytes` 告知浏览器可以分段请求。
4. `createReadStream(file, { start, end })`：按 Range 只读取需要的字节区间并转成 Web `ReadableStream`，避免整文件反复加载。
5. `Cache-Control: no-cache`：分片不长期缓存，防止刷新后命中旧的不完整响应。

#### 配套改动：兼容历史地址与 SW 缓存

上传接口 `app/api/upload/route.ts` 改为返回 `/api/files/${name}`；`next.config.ts` 加 rewrite，让数据库里已保存的历史 `/uploads/xxx` 头像无需重传也能继续用：

```ts
async rewrites() {
  return [{ source: '/uploads/:name', destination: '/api/files/:name' }]
},
async headers() {
  return [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
  ]
},
```

`public/sw.js` 升级到 `blog-v2-static-v4`，把媒体路径排除在缓存之外，激活时删除旧版本缓存；动态页与后台视频标签补 `controls preload="metadata" playsInline`：

```js
const CACHE = 'blog-v2-static-v4'
const NEVER_CACHE = /^\/(videos|music|uploads|api\/files)\//
```

**验证结果**：上传 → 返回新地址 → `HTTP 200 image/png`；历史 `/uploads/*` 地址同样 200；Range `0-1023` 与中间片段均返回 `206` 及正确 `Content-Range`，中间 1KB 片段约 14ms 返回；浏览器实测动态卡片视频可播放（9.85s / 3840×2160 / H.264），进度条正常前进；设置页与页头头像均正常渲染（410×407 原图）。

![个人设置页头像与页头头像正常渲染](./screenshots/05-settings-avatar.png)

*图 4：`/settings` 实拍——头像通过 `/api/files/[name]` 读取后正常显示，页头圆形头像同步更新；对应 2.6.2 修复。*

![动态页视频播放实拍](./screenshots/08-moments-video.png)

*图 5：`/moments` 实拍——动态卡片中的上传视频通过 Range 206 流式加载并正常播放（实测 `readyState=4`、`3840×2160`、进度前进至 2.876s）；对应 2.6.3 修复。*

> **适用边界**：本地磁盘方案要求 `public/uploads` 持久化，迁移或上云时不能只拷源码包——打包脚本默认排除 `public/uploads` 是出于隐私与体积考虑。上云时把 `app/api/upload/route.ts` 的 `writeFile` 换成 OSS/S3/Supabase Storage SDK 即可，前端读取地址不用改；同时要确认对象存储同样支持 Range 请求。

### 3.3 搜索结果 XSS 与畸形 URL 参数 500（2.6.0）

#### 现象与根因

搜索页直接把 `ts_headline` 的返回值交给 `dangerouslySetInnerHTML`。而 `ts_headline` 返回的是**文章正文的原始片段**，如果正文里包含 `<script>` 或 `<img onerror=...>`，就会在搜索结果页被执行，构成存储型 XSS。

另一类是 URL 参数没有边界收敛：`?page=abc` 让 `Number(raw)` 得到 `NaN`，传进 Prisma 的 `skip` 或 SQL 的 `OFFSET` 直接抛错 500；后台 `?status=FOO`、`?category=abc` 同样会触发 Prisma 类型校验失败；`/login?next=//evil.com` 则会造成开放重定向。

#### 代码实现：转义优先、白名单还原

`lib/search.ts`：

```ts
/**
 * ts_headline 返回的是文章正文原片断，可能含任意 HTML/脚本。
 * 搜索页用 dangerouslySetInnerHTML 输出，因此必须先整体转义，
 * 再只把 ts_headline 自己插入的 <mark> 标记还原回来。
 */
function sanitizeHeadline(headline: string): string {
  const plain = headline.replace(/<mark>/g, '\u0001').replace(/<\/mark>/g, '\u0002')
  return escapeHtml(cleanSnippet(plain))
    .replace(/\u0001/g, '<mark class="hl">')
    .replace(/\u0002/g, '</mark>')
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/**
 * 在已转义的文本上包裹 <mark>，中文查询也能高亮。
 * 用一次联合正则替换，避免多关键词时第二次替换命中刚插入的标签属性而破坏 HTML。
 */
export function highlightHtml(text: string, keyword: string): string {
  const terms = [...new Set(keyword.split(/\s+/).map((t) => t.trim()).filter(Boolean))]
    .map((t) => escapeHtml(t))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
  const out = escapeHtml(text)
  if (!terms.length) return out
  const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return out.replace(new RegExp(`(?:${pattern})`, 'gi'), (m) => `<mark class="hl">${m}</mark>`)
}
```

这里的顺序很关键：先把 `<mark>` 换成控制字符占位 → `cleanSnippet` 剥离 Markdown 符号 → `escapeHtml` 把 `< > & " '` 全部转义 → 最后只把两个占位符还原成白名单标签。这样正文里的任何 HTML 都只会作为纯文本显示，而高亮能力完整保留。`highlightHtml` 先转义再做**一次联合正则**替换，避免多关键词场景下第二次替换把刚插入的 `<mark class="hl">` 的属性拆坏。

`lib/utils.ts` 的边界收敛函数：

```ts
import { pinyin } from 'pinyin-pro'

export function slugify(input: string, fallback = 'post'): string {
  const withPinyin = input.replace(/[\u4e00-\u9fa5]+/g, (m) =>
    ` ${pinyin(m, { toneType: 'none', type: 'array' }).join('-')} `
  )
  const s = withPinyin
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
  return s || `${fallback}-${Date.now().toString(36)}`
}

export function parsePage(raw: unknown, max = 100_000): number {
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, max)
}

/** 站内回跳地址：只接受以单个 / 开头的路径，杜绝 //evil.com 形式的开放重定向 */
export function safeNextPath(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return fallback
  if (/[\r\n\\]/.test(next)) return fallback
  return next
}
```

**输入 → 处理 → 输出的断言表**（可直接作为单测用例）：

| 输入 | 函数 | 输出 | 说明 |
|---|---|---|---|
| `'abc'` / `''` / `-3` | `parsePage()` | `1` | 不再产生 `NaN` |
| `'999999999'` | `parsePage()` | `100000` | 上限保护，避免超大 OFFSET |
| `'//evil.com'` / `'https://evil.com'` | `safeNextPath()` | `'/'` | 阻断开放重定向 |
| `'/settings?tab=profile'` | `safeNextPath()` | 原值 | 站内路径保留 |
| `'中文专栏标题'` | `slugify()` | 拼音连字符 slug | 不再退化成 `-时间戳` |
| `'<script>alert(1)</script> Next.js'` | `sanitizeHeadline()` | `&lt;script&gt;...` | 脚本被转义，仅 `<mark>` 保留 |

![搜索结果关键词高亮实拍](./screenshots/03-search-highlight.png)

*图 6：`/search?q=博客` 实拍——命中 3 条结果，关键词 `<mark class="hl">` 高亮正常，摘要里的正文内容以纯文本安全输出；对应 3.3 节 XSS 防护与高亮逻辑。*

> **适用边界**：搜索的 `TSVECTOR` 采用运行时表达式计算（见 `lib/search.ts` 注释），而不是 PostgreSQL 生成列——Prisma schema 无法映射生成列，执行 `prisma db push` 会把它当多余列删掉导致搜索 500。因此本项目规定**改数据库结构只用 `npx prisma migrate deploy`**；需要索引加速时执行幂等的 `npm run db:search-index` 建表达式索引。中文检索目前是 `ILIKE` + `pg_trgm` 兜底，数据量上万或需要更准分词时建议换 Meilisearch 或在 Linux 上装 `zhparser`。

### 3.4 登录链路：GitHub OAuth 与邮箱注册（2.6.1）

#### 四个真实问题

用户反馈「GitHub 登录用不了」后，逐段排查 OAuth 全链路，定位出四个叠加缺陷：

| # | 问题 | 原表现 | 修复 |
|---|---|---|---|
| 1 | 回调地址写错 | `.env` / `.env.example` 配的是 `/auth/github/callback`，实际路由是 `/api/auth/github/callback` | 全部改正，README 补充 OAuth App 申请步骤 |
| 2 | 未配置凭证 | 点击按钮直接返回 500 JSON 给终端用户 | 重定向到 `/login?err=not_configured`，页面显示中文提示 |
| 3 | 回调错误无提示 | `?err=github_token` 等错误码从未渲染，用户只看到干净的登录页 | `LoginForm` 建立 `OAUTH_ERRORS` 中文映射 |
| 4 | 缺少 CSRF 防护 | 发起授权无 `state` | 生成随机 `state` 写入 httpOnly cookie，回调严格比对 |

#### 代码实现：发起授权 + `state`

`app/api/auth/github/route.ts`：

```ts
import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'

export async function GET(req: Request) {
  const clientId = process.env.GITHUB_CLIENT_ID
  const clientSecret = process.env.GITHUB_CLIENT_SECRET
  const callback = process.env.GITHUB_CALLBACK

  if (!clientId || !clientSecret || !callback) {
    return NextResponse.redirect(new URL('/login?err=not_configured', req.url))
  }

  // state 防 CSRF：回调时校验，避免登录 CSRF / 账号被绑定到攻击者的 GitHub
  const state = randomBytes(16).toString('hex')
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    scope: 'read:user user:email',
    state,
  })

  const res = NextResponse.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`)
  res.cookies.set('github_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 10,
  })
  return res
}
```

#### 代码实现：回调校验、隐藏邮箱兜底与账号归并

`app/api/auth/github/callback/route.ts`（核心片段）：

```ts
const fail = (req: Request, err: string) =>
  NextResponse.redirect(new URL(`/login?err=${err}`, req.url))

export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')

  // GitHub 用户点了 Cancel：没有 code，不算错误
  if (!code) return fail(req, 'no_code')

  // state 校验：防止登录 CSRF
  const jar = await cookies()
  const storedState = jar.get('github_oauth_state')?.value
  if (!state || !storedState || state !== storedState) return fail(req, 'state_mismatch')
  jar.delete('github_oauth_state')
  // ... 换 access_token、拉 /user/emails、按 githubId/email 归并或创建用户、createSession
}
```

几个容易忽略的细节：

- 用户点 Cancel 没有 `code`，归类为 `no_code`（友好提示），与真正的失败区分开；
- `state` 校验通过后立刻 `jar.delete()`，避免复用；
- GitHub 用户设置「隐藏邮箱」时 `/user` 返回 `email: null`，额外请求 `/user/emails` 取 `primary && verified` 的邮箱，仍取不到才用 `${gh.login}@github.local` 占位；
- 账号归并顺序：先按 `githubId` 找，找不到再按 `email` 关联已有账号并补写 `githubId`，都没有才创建新用户；若库中用户数为 0 则自动赋予 `ADMIN`；
- 邮箱注册/登录链路独立于 OAuth，不受 GitHub 凭证配置影响，已通过 curl 与真实浏览器回归验证。

`components/LoginForm.tsx` 的错误映射：

```ts
/** GitHub OAuth 各失败码对应的用户可读提示 */
const OAUTH_ERRORS: Record<string, string> = {
  not_configured: 'GitHub 登录尚未配置：请在 .env 中填写 GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET / GITHUB_CALLBACK 后重启服务。目前可先用邮箱登录。',
  no_code: '已取消 GitHub 授权，可重试或使用邮箱登录。',
  state_mismatch: '登录请求已过期或校验失败，请重新点击「使用 GitHub 登录」。',
  github_token: '获取 GitHub 授权令牌失败，请稍后重试。',
  github_user: '读取 GitHub 用户信息失败，请稍后重试。',
  github_failed: 'GitHub 登录失败，请稍后重试或使用邮箱登录。',
}
```

![登录页 OAuth 未配置中文提示](./screenshots/04-login-oauth-tip.png)

*图 7：`/login?err=not_configured` 实拍——未填写 GitHub OAuth 凭证时展示可操作的中文引导，而不是向用户抛出 500 JSON；同时邮箱登录/注册表单可用；对应 3.4 节修复。*

> **适用边界**：代码层缺陷已全部修复，但**真正启用 GitHub 登录仍需用户自己在 GitHub 创建 OAuth App**，把 Client ID / Client Secret 填入 `.env`，并把 Authorization callback URL 配成与实际访问地址完全一致的 `http://<host>:<port>/api/auth/github/callback`（端口也要匹配）。这是外部凭证依赖，不是代码 bug。

---

## 4. UI 专业化改版与工程化交付

### 4.1 深色优先设计系统（2.6.0）

旧版视觉的问题不是「不够花」，而是**视觉噪声盖过了内容**：3D 倾斜卡片、流光扫过、大面积发光阴影、用 emoji 当图标、`100vw` 导致的横向滚动条。改版策略是「变量统一 + 减法」：

`app/globals.css` 主题变量（默认深色）：

```css
:root {
  color-scheme: dark;

  --bg: #0a0c11;
  --bg-elevated: #0e1118;
  --surface: #12161f;
  --surface-2: #191e29;
  --surface-3: #222837;
  --text: #e8ebf2;
  --text-strong: #f7f8fb;
  --text-muted: #929bad;
  --text-faint: #666f80;
  --border: #252b38;
  --border-strong: #354054;

  --brand: #f472b6;
  --brand-strong: #ec4899;
  --brand-soft: rgba(244, 114, 182, 0.12);
  --brand-line: rgba(244, 114, 182, 0.35);

  --radius-sm: 8px;
  --radius: 12px;
  --radius-lg: 16px;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.16);
  --shadow-hover: 0 12px 32px rgba(0, 0, 0, 0.36);
}
```

浅色主题由 `:root[data-theme='light']` 覆写同一套变量，组件只引用变量、不硬编码颜色。主题切换采用**纯点击**（页头按钮写 `localStorage['blog-theme']`），并在 `app/layout.tsx` 首帧前注入脚本避免闪白：

```tsx
{/* 在首帧前应用主题，避免深浅色切换闪白 */}
<script
  dangerouslySetInnerHTML={{
    __html: "try{if(localStorage.getItem('blog-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}",
  }}
/>
```

![点击页头按钮切换后的浅色主题](./screenshots/09-home-light.png)

*图 8：同一首页点击页头「切换到浅色」后的实拍——浅色主题由 `:root[data-theme='light']` 覆写同一套变量，首帧前应用脚本避免闪白，页头图标切换为月亮。*

![管理后台概览实拍](./screenshots/07-admin-dashboard.png)

*图 9：`/admin` 概览实拍——统计卡片、阅读 TOP 5 与侧边导航全部使用第 4.1 节的统一设计变量与组件样式，无 3D 倾斜、流光扫过或 emoji 图标。*

改版同时明确保留全部既有功能：视频背景、音乐播放器、打字机、站点统计、专栏审核、代码高亮与一键复制，只是收敛了呈现方式与动效强度，并尊重 `prefers-reduced-motion`。`PostCard` 从 3D 倾斜 Client 组件简化为 Server 组件，减少不必要的客户端 JS。

### 4.2 解压包一键启动失败与锁定依赖（2.6.4）

#### 用户现场日志

```text
[3/4] Checking build output ...
no build found - building now, this takes 2-5 minutes ...
Need to install the following packages:
next@16.5.3
Ok to proceed? (y) y
The module 'react' was not found.
The module 'react-dom' was not found.
⚠ Attempted to load @next/swc-win32-x64-msvc, but an error occurred:
  ...\next-swc.win32-x64-msvc.node is not a valid Win32 application.
⨯ Failed to load SWC binary for win32/x64
```

#### 根因链

解压目录里没有 `node_modules` → 启动脚本用 `npx next build` → `npx` 绕过 `package-lock.json` 联网拉最新版 `16.5.3` → 该版本的 `@next/swc-win32-x64-msvc` 二进制只下载了 48MB（正常约 106MB，文件不完整）→ 加载时报 `not a valid Win32 application`，同时 `react` / `react-dom` 也没装，构建直接失败。

#### 修复方案

`start.bat` 的两处关键改动：**缺依赖先 `npm ci` 按 lock 装锁定版本，之后全程调用本地 `node_modules\.bin\next.cmd`，不给 `npx` 任何拉新版的机会**。

```bat
rem ---------- 3. dependencies (locked versions) ----------
echo [3/6] Checking dependencies ...
cd /d "%APP%"
if not exist "node_modules\.bin\next.cmd" (
    echo       node_modules missing - installing from package-lock.json ...
    call npm ci --no-audit --no-fund
) else (
    echo       dependencies ready
)

rem ---------- 5. build if needed ----------
if not exist ".next\BUILD_ID" (
    call "node_modules\.bin\next.cmd" build --webpack
)
```

同时解决「打包包按安全规则不含 `.env`」带来的二次故障：新增 `scripts/init-env.mjs`，已有 `.env` 绝不覆盖，缺失时从 `.env.example` 生成并填入 64 位随机 `SESSION_SECRET` 与本机 PostgreSQL 地址：

```js
if (existsSync(envPath)) {
  console.log('[init-env] .env exists - keeping it untouched')
  process.exit(0)
}

const dbUrl = dbArgIdx >= 0 && process.argv[dbArgIdx + 1]
  ? process.argv[dbArgIdx + 1]
  : 'postgresql://blog:blog123@127.0.0.1:5432/blog_v2?schema=public'

const secret = randomBytes(32).toString('hex')

let content = readFileSync(examplePath, 'utf8')
  .replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="${dbUrl}"`)
  .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${secret}"`)
```

**验证**：在无 `node_modules`、无 `.env` 的全新目录跑完整链路，`npm ci` 装到 `next 16.4.3` + SWC 106MB，`.env` 自动生成，本地 `next.cmd build --webpack` 构建成功；`STARTUP.md` 排障表同步补上 SWC 与 `.env` 两条。

> **为什么 Windows 必须加 `--webpack`**：Next.js 16 默认启用 Turbopack，在本机 Windows + Node 22 环境会在编译阶段无输出卡死 10 分钟以上；加 `--webpack` 后约 2 分钟完成。这是环境相关的工程取舍，Linux / macOS 可不加。

### 4.3 打包体积异常与清理

发版打包时发现轻量包 145MB、完整包 232MB，远超源码应有的体积。原因是验证期生成的 `.next-verify*` 临时构建目录里包含多个 100MB+ 的 webpack `.pack` 缓存，而 `scripts/pack.py` 只排除了 `.next`，没有排除 `.next*`：

```python
# .next* 同时覆盖正式构建目录与验证期临时目录（.next-verify*）
dirnames[:] = [d for d in dirnames
               if d not in skip_dirs
               and not d.startswith('.git')
               and not d.startswith('.next')]
```

修复后轻量包 **5.32MB**、完整包 **91.36MB**。工程清理阶段则先做 956MB 完整备份，再按精确路径删除 `.next-verify`～`.next-verify5`、2 个未引用上传文件和 `tsconfig.tsbuildinfo`，共释放约 958MB；`.next`、`node_modules`、`.git`、`legacy/`、`.env` 与数据库仍在引用的媒体文件全部保留。

---

## 5. 完整验证矩阵与质量门禁

### 5.1 发版前的四步门禁

```bash
# 1) TypeScript 严格类型检查
npx tsc --noEmit

# 2) 构建（Windows 必加 --webpack）
node_modules\.bin\next.cmd build --webpack

# 3) 启动站点后跑 45 项冒烟体检
npm run smoke

# 4) 打源码包（默认排除依赖、.next*、.env、public/uploads 与大媒体）
npm run pack
```

### 5.2 实测结果汇总

| 验证项 | 方法 | 结果 |
|---|---|---|
| 类型与构建 | `tsc --noEmit` + `next build --webpack` | 通过 |
| 邮箱注册 / 登录 | curl + 真实浏览器表单提交 | 通过 |
| 历史头像兼容 | `/uploads/*` 与 `/api/files/*` 请求 | 均 `200 image/png`，页头/设置页渲染正常 |
| 视频 Range | `Range: bytes=0-1023` 与中间片段 | `206` + 正确 `Content-Range`，中间 1KB 约 14ms |
| 视频播放 | 真实浏览器动态卡片播放 | 9.85s / 3840×2160 / H.264，进度正常 |
| CSDN 外链图片 | Edge 滚动加载整篇文章 | **15/15 加载成功，0 破损** |
| 全新目录启动 | 空目录 `start.bat` 全链路 | `npm ci` → 16.4.3 / SWC 106MB → `.env` 生成 → 构建成功 |
| 打包体积 | `npm run pack` 前后对比 | 145MB → 5.32MB；232MB → 91.36MB |
| 冒烟体检 | `npm run smoke` | 45 项页面 / SEO / 搜索 / 登录 / 后台 / API 检查 |

### 5.3 高频故障速查表

| 现象 | 原因 | 处理 |
|---|---|---|
| 页面全 500、数据库连接失败 | PostgreSQL 便携版未启动 | 双击 `start.bat` 自动拉起 |
| `Failed to load SWC binary ... not a valid Win32 application` | 用了 `npx next` 拉到新版且二进制下载不完整 | 用 `start.bat`（自动 `npm ci`）或手动 `npm ci` 后调本地 `next.cmd` |
| 构建卡住十分钟无输出 | Turbopack 在本机卡死 | 构建命令加 `--webpack` |
| 上传图片 / 视频裂开 | `next start` 不 serve 运行时新增的 `public` 文件 | 确认走 `/api/files/*` 与 `next.config.ts` rewrite |
| 文章外链图片只显示 alt 文字 | 图床 Referer 防盗链 403 | 确认 `referrerPolicy="no-referrer"` |
| 改了代码但页面没变 | 生产模式读构建产物 | 用 `dev.bat`，或重新 `build --webpack` |
| 搜索页 500 | 执行了 `prisma db push` 删掉全文索引对象 | 只用 `prisma migrate deploy`，再跑 `npm run db:search-index` |

---

## 6. 已知取舍、适用边界与总结

### 6.1 明确列出未解决与外部依赖

一篇可信的工程复盘不能只写「修好了」，还要说清哪些边界仍未消除：

| 项 | 现状 | 建议 |
|---|---|---|
| GitHub OAuth 凭证 | 代码层 bug 已修复，但 `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` 需用户自行申请 | 按 README 建 OAuth App，回调地址与访问地址端口完全一致 |
| 文章外链图片 | 解决了防盗链 403，仍依赖 CSDN 图床长期可用 | 要完全自包含，把图片下载到 `public/uploads/` 并批量改正文 |
| 历史动态残留 | `id=5` 的动态引用 `/uploads/1793365243632-v3e4to.png`，磁盘无该文件或裂图 | 属旧数据缺失，需重新上传或清理该条动态 |
| 媒体与用户数据 | 源码包默认排除 `public/uploads`、`public/videos`、`public/music`、`data/` | 完整迁移需单独备份数据库与上传目录 |
| 文件存储 | 当前写本地磁盘 | 上云时替换 `app/api/upload/route.ts` 的 `writeFile` 为对象存储 SDK |
| 中文全文检索 | `ILIKE` + `pg_trgm` 兜底，未装 `zhparser` / `pg_jieba` | 数据量上万或需更准分词时换 Meilisearch 或 Linux + `zhparser` |
| 定时发布 | 「懒惰调度」：后台列表加载时发布到期草稿，不精确 | 量大时改 cron 定时打 `/api/cron/publish` |
| 后台鉴权 | layout + 每个 Server Action 双重校验（middleware 在 Edge Runtime 拿不到 Prisma 判角色） | 保持双重校验，不要依赖 middleware 做角色判定 |

### 6.2 可复用的五条工程经验

1. **先做证据对照，再改代码**：CSDN 图片问题通过「无 Referer 200 / 本站 Referer 403 / 白名单 Referer 200」三组对照锁定根因，避免了盲目改数据库或加代理。
2. **区分「构建期静态」与「运行时动态」**：Next.js 生产模式只 serve 构建期已知的 `public` 文件，用户上传内容必须走自己的读取 API。
3. **自己实现文件接口要同时补三件事**：路径白名单防穿越、`stat` 拿元信息避免整文件读入、Range 206 流式返回支撑视频拖动。
4. **把不可信输入收敛在边界**：`parsePage` / `safeNextPath` / 状态白名单 / `sanitizeHeadline`，比在每个业务分支里补 `try/catch` 更可靠；涉及 `dangerouslySetInnerHTML` 时坚持「先整体转义，再白名单还原」。
5. **交付物要按真实使用场景验证**：能在开发机上跑通不算完，必须拿「无 `node_modules`、无 `.env` 的全新解压目录」验证一键启动，才能发现 `npx` 绕过 lock 这种隐蔽故障。

### 6.3 小结

`characteristic·博客` 从 Flask + SQLite 的 V1 迁移到 Next.js 16 + PostgreSQL 的 V2，再用 `2.6.0`～`2.6.5` 六个版本把「登录、上传、图片、视频、打包启动」几条真实用户链路逐一闭环。这轮迭代最有价值的地方不在于加了某个功能，而在于**每一个修复都能给出可复现的现象、可核对的根因证据、可追溯的代码位置和明确的适用边界**——这也是工程化维护与个人玩具项目之间最实在的差距。

> 本文对应快照：`my_blog_V2.6.5_src_full_20261225`。复现时请以该快照的 `package.json`、`CHANGELOG.md` 与文中所列源码为准；升级 Next.js / React 大版本前，建议先按第 5 节的门禁跑完整回归。
