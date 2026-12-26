import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ ok: false, msg: '请先登录' }, { status: 401 })
  }

  let body: { nick?: string; bio?: string; avatar?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, msg: '请求格式错误' }, { status: 400 })
  }
  const { nick, bio, avatar } = body

  if (typeof nick !== 'string' || !nick.trim()) {
    return NextResponse.json({ ok: false, msg: '昵称不能为空' }, { status: 400 })
  }
  if (nick.trim().length > 40) {
    return NextResponse.json({ ok: false, msg: '昵称过长（最多 40 字）' }, { status: 400 })
  }
  // 头像只允许站内上传路径或 data URI，不接受任意外链
  const nextAvatar = typeof avatar === 'string' ? avatar.trim() : ''
  if (nextAvatar && !nextAvatar.startsWith('/api/files/') && !nextAvatar.startsWith('/uploads/') && !nextAvatar.startsWith('data:image/')) {
    return NextResponse.json({ ok: false, msg: '头像地址不合法' }, { status: 400 })
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      nick: nick.trim(),
      bio: typeof bio === 'string' ? bio.trim() || null : null,
      avatar: nextAvatar || null,
    },
  })

  return NextResponse.json({ ok: true })
}
