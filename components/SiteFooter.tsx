import Link from 'next/link'

export function SiteFooter({ siteName, desc }: { siteName: string; desc: string }) {
  return (
    <footer className="site-footer">
      <div className="container-site">
        <div className="footer-grid" style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1fr', gap: 32, paddingTop: 34, paddingBottom: 26 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 8 }}>
              <span className="brand-mark" aria-hidden>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                  <path d="M4 17.5 12 4l8 13.5" /><path d="M7.5 17.5 12 10l4.5 7.5" />
                </svg>
              </span>
              <span style={{ fontWeight: 650, fontSize: 15, color: 'var(--text-strong)' }}>{siteName}</span>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{desc}</p>
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 9, fontSize: 13, color: 'var(--text-strong)' }}>内容</div>
            <div style={{ display: 'grid', gap: 5 }}>
              <Link href="/blog" className="muted" style={{ fontSize: 13 }}>全部文章</Link>
              <Link href="/archive" className="muted" style={{ fontSize: 13 }}>归档</Link>
              <Link href="/column" className="muted" style={{ fontSize: 13 }}>专栏</Link>
              <Link href="/moments" className="muted" style={{ fontSize: 13 }}>动态</Link>
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 9, fontSize: 13, color: 'var(--text-strong)' }}>订阅</div>
            <div style={{ display: 'grid', gap: 5 }}>
              <a href="/feed.xml" className="muted" style={{ fontSize: 13 }}>RSS</a>
              <a href="/sitemap.xml" className="muted" style={{ fontSize: 13 }}>站点地图</a>
              <Link href="/search" className="muted" style={{ fontSize: 13 }}>搜索</Link>
            </div>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, paddingBottom: 18, textAlign: 'center', fontSize: 12, color: 'var(--text-faint)' }}>
          © {new Date().getFullYear()} {siteName} · 著作权归 @谁暖了冬季 所有
        </div>
      </div>
      <style>{`@media(max-width:640px){.footer-grid{grid-template-columns:1fr 1fr !important;}}`}</style>
    </footer>
  )
}
