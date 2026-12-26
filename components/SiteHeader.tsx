'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { DEFAULT_AVATAR } from '@/lib/utils'

type Me = { id: number; nick: string; avatar: string | null; role: string } | null

const NAV = [
  { href: '/', label: '首页' },
  { href: '/blog', label: '文章' },
  { href: '/archive', label: '归档' },
  { href: '/column', label: '专栏' },
  { href: '/moments', label: '动态' },
]

const IconSearch = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
  </svg>
)
const IconSun = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
  </svg>
)
const IconMoon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
  </svg>
)
const IconMenu = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
)
const IconWrite = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />
  </svg>
)

/** 登录态由客户端读取 /api/me，保证页面本身可静态化 + ISR */
export function SiteHeader({ siteName }: { siteName: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [me, setMe] = useState<Me>(null)
  const [light, setLight] = useState(false)
  const userRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setMe(j.user ?? null))
      .catch(() => {})
  }, [pathname])

  useEffect(() => { setLight(document.documentElement.dataset.theme === 'light') }, [])

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  const toggleTheme = () => {
    const next = light ? 'dark' : 'light'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('blog-theme', next) } catch { /* 隐私模式忽略 */ }
    setLight(!light)
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  return (
    <header className="site-header">
      <div className="container-site header-inner">
        <Link href="/" className="brand" aria-label={siteName}>
          <span className="brand-mark" aria-hidden>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M4 17.5 12 4l8 13.5" /><path d="M7.5 17.5 12 10l4.5 7.5" />
            </svg>
          </span>
          <span className="brand-name">{siteName}</span>
        </Link>

        <nav className="nav nav-desktop" aria-label="主导航">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`nav-link ${isActive(n.href) ? 'active' : ''}`}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`)
            }}
            className="search-box"
          >
            <IconSearch />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索文章…" aria-label="搜索文章" />
          </form>

          <button className="icon-btn" onClick={toggleTheme} aria-label={light ? '切换到深色' : '切换到浅色'}
                  title={light ? '切换到深色' : '切换到浅色'}>
            {light ? <IconMoon /> : <IconSun />}
          </button>

          <button className="icon-btn mobile-menu-btn" onClick={() => setMobileOpen(!mobileOpen)}
                  aria-label="展开导航" title="展开导航">
            <IconMenu />
          </button>

          <div style={{ position: 'relative' }} ref={userRef}>
            {me ? (
              <>
                <Link href="/admin/posts/new" className="btn btn-primary btn-sm">
                  <IconWrite /> 写文章
                </Link>
                <button className="user-menu-btn" style={{ marginLeft: 8 }} onClick={() => setMenuOpen(!menuOpen)}
                        aria-label="用户菜单" aria-expanded={menuOpen}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={me.avatar || DEFAULT_AVATAR} alt="" />
                  <span className="nick">{me.nick}</span>
                </button>
                {menuOpen && (
                  <div className="dropdown">
                    {me.role === 'ADMIN' && (
                      <>
                        <Link href="/admin" onClick={() => setMenuOpen(false)}>管理后台</Link>
                        <Link href="/admin/posts" onClick={() => setMenuOpen(false)}>文章管理</Link>
                        <Link href="/admin/comments" onClick={() => setMenuOpen(false)}>评论审核</Link>
                      </>
                    )}
                    <Link href={`/u/${me.id}`} onClick={() => setMenuOpen(false)}>我的主页</Link>
                    <Link href="/settings" onClick={() => setMenuOpen(false)}>个人设置</Link>
                    <Link href="/bookmarks" onClick={() => setMenuOpen(false)}>我的收藏</Link>
                    <a href="/api/auth/logout">退出登录</a>
                  </div>
                )}
              </>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm">登录</Link>
            )}
          </div>
        </div>
      </div>

      {mobileOpen && (
        <nav className="mobile-nav" aria-label="移动端导航">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`nav-link ${isActive(n.href) ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}>
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
