import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/db'
import { createSession, hashPassword } from '@/lib/auth'

type GithubUser = {
  id: number
  login: string
  email: string | null
  avatar_url: string | null
  name: string | null
}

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

  const clientId = process.env.GITHUB_CLIENT_ID
  const clientSecret = process.env.GITHUB_CLIENT_SECRET
  const callback = process.env.GITHUB_CALLBACK
  if (!clientId || !clientSecret || !callback) return fail(req, 'not_configured')

  try {
    // 1. 换 access_token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callback }),
    })
    const tokenJson = (await tokenRes.json()) as { access_token?: string; error?: string }
    if (!tokenJson.access_token) return fail(req, 'github_token')

    // 2. 拉用户信息（GitHub 隐藏邮箱时取 /user/emails 的主邮箱，仍拿不到就用占位地址）
    const headers = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'my-blog-v2',
    }
    const userRes = await fetch('https://api.github.com/user', { headers })
    const gh = (await userRes.json()) as GithubUser
    if (!gh?.id) return fail(req, 'github_user')

    let email = gh.email || ''
    if (!email) {
      try {
        const emailsRes = await fetch('https://api.github.com/user/emails', { headers })
        const emails = (await emailsRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>
        email = emails.find((e) => e.primary && e.verified)?.email || emails.find((e) => e.verified)?.email || ''
      } catch { /* 拿不到就用占位地址，不影响登录 */ }
    }
    email = email || `${gh.login}@github.local`

    // 3. 先按 githubId 找，再按 email 归并，都没有则创建
    let user = await prisma.user.findUnique({ where: { githubId: String(gh.id) } })
    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email } })
      if (byEmail) {
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: { githubId: String(gh.id), githubLogin: gh.login, avatar: byEmail.avatar || gh.avatar_url },
        })
      } else {
        const total = await prisma.user.count()
        user = await prisma.user.create({
          data: {
            email,
            nick: gh.name || gh.login,
            password: hashPassword(randomBytes(24).toString('hex')),
            avatar: gh.avatar_url,
            githubId: String(gh.id),
            githubLogin: gh.login,
            role: total === 0 ? 'ADMIN' : 'USER',
          },
        })
      }
    }

    await createSession({
      id: user.id,
      email: user.email,
      nick: user.nick,
      avatar: user.avatar,
      role: user.role,
    })

    return NextResponse.redirect(new URL('/', req.url))
  } catch (e) {
    console.error('[github oauth]', e)
    return fail(req, 'github_failed')
  }
}
