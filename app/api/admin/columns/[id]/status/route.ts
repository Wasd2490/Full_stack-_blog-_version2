import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

const ALLOWED = ['DRAFT', 'PENDING', 'PUBLISHED'] as const

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser()
  if (!user || user.role !== 'ADMIN') {
    return NextResponse.json({ ok: false, msg: '没有权限' }, { status: 403 })
  }

  const { id } = await params
  const columnId = Number(id)
  if (!Number.isInteger(columnId) || columnId < 1) {
    return NextResponse.json({ ok: false, msg: '无效的专栏ID' }, { status: 400 })
  }

  let body: { status?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, msg: '请求格式错误' }, { status: 400 })
  }
  if (!ALLOWED.includes(body.status as (typeof ALLOWED)[number])) {
    return NextResponse.json({ ok: false, msg: '无效的状态' }, { status: 400 })
  }

  const column = await prisma.column.findUnique({ where: { id: columnId }, select: { slug: true } })
  if (!column) return NextResponse.json({ ok: false, msg: '专栏不存在' }, { status: 404 })

  await prisma.column.update({
    where: { id: columnId },
    data: { status: body.status },
  })

  // 前台专栏列表是 ISR 300s，不主动失效的话审核通过后最长 5 分钟才可见
  revalidatePath('/column')
  revalidatePath(`/column/${column.slug}`)
  revalidatePath('/admin/columns')
  return NextResponse.json({ ok: true })
}
