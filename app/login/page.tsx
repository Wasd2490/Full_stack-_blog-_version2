import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { LoginForm } from '@/components/LoginForm'
import { safeNextPath } from '@/lib/utils'

export const metadata: Metadata = {
  title: '登录',
  description: '登录后可以评论、点赞与收藏',
  robots: { index: false, follow: false },
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const sp = await searchParams
  const next = safeNextPath(sp.next)
  const err = typeof sp.err === 'string' ? sp.err : ''
  const user = await getSessionUser()
  if (user) redirect(next)

  return (
    <div className="container-site page" style={{ maxWidth: 420 }}>
      <h1 className="page-title" style={{ textAlign: 'center' }}>登录</h1>
      <LoginForm next={next} err={err} />
    </div>
  )
}
