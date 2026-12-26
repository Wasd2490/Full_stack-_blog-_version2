import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { slugify } from '@/lib/utils'

export async function POST(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ ok: false, msg: '请先登录' }, { status: 401 })
  }

  let body: { title?: string; description?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, msg: '请求格式错误' }, { status: 400 })
  }

  const title = (body.title ?? '').trim()
  if (!title) {
    return NextResponse.json({ ok: false, msg: '专栏标题不能为空' }, { status: 400 })
  }
  if (title.length > 100) {
    return NextResponse.json({ ok: false, msg: '标题过长（最多 100 字）' }, { status: 400 })
  }

  // 与文章/分类保持同一套拼音 slug 规则；原先的正则会把中文标题清空成 "-时间戳"
  const slug = `${slugify(title, 'column')}-${Date.now().toString(36)}`

  await prisma.column.create({
    data: {
      title,
      slug,
      description: (body.description ?? '').trim() || null,
      status: 'DRAFT',
      ownerId: user.id,
    },
  })

  return NextResponse.json({ ok: true })
}
