import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'

/**
 * 发起 GitHub OAuth。
 * 回调地址严格取自环境变量（且必须是 /api/auth/github/callback），
 * 避免 V1 里把 127.0.0.1 或错误路径写死的踩坑重演。
 * 未配置凭证时跳回登录页并显示明确提示，不再甩给用户一个 500 JSON。
 */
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
