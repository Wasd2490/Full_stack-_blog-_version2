import Link from 'next/link'
import { prisma } from '@/lib/db'
import { PostCard } from '@/components/PostCard'
import { BlogSidebar } from '@/components/BlogSidebar'
import { getSetting, SETTINGS } from '@/lib/db'
import { TypeWriter } from '@/components/TypeWriter'
import { HeroCanvas } from '@/components/HeroCanvas'
import { formatDate } from '@/lib/utils'

export const revalidate = 60

const SITE_NAME = process.env.SITE_NAME || 'characteristic·博客'

/** 首屏文案与站名解耦，便于单独调整 */
const HERO_TITLE = 'characteristic·博客'
const HERO_SUBTITLE = '在星空下持续写作'
const HERO_TYPED = ['全栈开发', '单片机与嵌入式', '机器视觉']

const PAGE_SIZE = 8

export default async function HomePage() {
  const [posts, pinned, total, moments, notice, hotPosts, totalViews, totalComments, totalTags] = await Promise.all([
    prisma.post.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE,
      select: {
        id: true, title: true, slug: true, excerpt: true, publishedAt: true,
        viewCount: true, likeCount: true, commentCount: true, wordCount: true,
        category: { select: { name: true, slug: true } },
        author: { select: { nick: true, avatar: true } },
        tags: { select: { tag: { select: { name: true, slug: true } } } },
      },
    }),
    prisma.post.findMany({
      where: { status: 'PUBLISHED', pinned: true },
      orderBy: [{ publishedAt: 'desc' }],
      take: 2,
      select: {
        id: true, title: true, slug: true, excerpt: true, publishedAt: true,
        viewCount: true, likeCount: true, commentCount: true, wordCount: true,
        category: { select: { name: true, slug: true } },
        author: { select: { nick: true, avatar: true } },
        tags: { select: { tag: { select: { name: true, slug: true } } } },
      },
    }),
    prisma.post.count({ where: { status: 'PUBLISHED' } }),
    prisma.moment.findMany({ orderBy: { createdAt: 'desc' }, take: 3 }),
    getSetting(SETTINGS.SITE_NOTICE, ''),
    prisma.post.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ viewCount: 'desc' }, { likeCount: 'desc' }],
      take: 5,
      select: { id: true, title: true, slug: true, viewCount: true },
    }),
    prisma.post.aggregate({ _sum: { viewCount: true } }),
    prisma.comment.count({ where: { status: 'APPROVED' } }),
    prisma.tag.count(),
  ])

  const shape = (p: (typeof posts)[number]) => ({ ...p, tags: p.tags.map((t) => t.tag) })

  const stats = [
    { label: '文章', value: total },
    { label: '阅读', value: totalViews._sum.viewCount || 0 },
    { label: '评论', value: totalComments },
    { label: '标签', value: totalTags },
  ]

  return (
    <>
      <section className="hero">
        <HeroCanvas />
        <div className="hero-inner">
          <span className="hero-eyebrow">{SITE_NAME}</span>
          <h1 className="hero-title">
            <span className="hero-accent">{HERO_TITLE}</span>
          </h1>
          <p className="hero-typed"><TypeWriter words={HERO_TYPED} /></p>
          <p className="hero-subtitle">{HERO_SUBTITLE}</p>

          <div className="hero-stats">
            {stats.map((s) => (
              <div key={s.label} className="hero-stat">
                <div className="value">{s.value.toLocaleString('zh-CN')}</div>
                <div className="label">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="hero-actions">
            <Link href="/blog" className="btn btn-primary">浏览全部文章</Link>
            <Link href="/archive" className="btn btn-ghost">归档时间线</Link>
            <a href="/feed.xml" className="btn btn-ghost">订阅 RSS</a>
          </div>

          {notice && <p className="hero-notice">公告 · {notice}</p>}
          <div className="hero-scroll" aria-hidden>向下浏览</div>
        </div>
      </section>

      <div className="container-site page">
        <div className="grid-two">
          <div className="stack-lg">
            {pinned.length > 0 && (
              <section>
                <div className="section-head">
                  <h2 className="section-title">置顶推荐</h2>
                </div>
                <div className="stack">
                  {pinned.map((p, i) => <PostCard key={p.id} post={{ ...shape(p), pinned: true }} index={i} />)}
                </div>
              </section>
            )}

            <section>
              <div className="section-head">
                <h2 className="section-title">最新文章</h2>
                <Link href="/blog" className="section-more">查看全部 →</Link>
              </div>
              {posts.length === 0 ? (
                <div className="card" style={{ padding: 40, textAlign: 'center' }}>
                  <p className="muted">还没有发布文章，去后台写第一篇吧。</p>
                  <Link href="/admin/posts/new" className="btn btn-primary" style={{ marginTop: 12 }}>写文章</Link>
                </div>
              ) : (
                <div className="stack">
                  {posts.map((p, i) => <PostCard key={p.id} post={shape(p)} index={i} />)}
                </div>
              )}
              {total > posts.length && (
                <div style={{ textAlign: 'center', marginTop: 20 }}>
                  <Link href="/blog" className="btn">查看更多文章</Link>
                </div>
              )}
            </section>

            {moments.length > 0 && (
              <section>
                <div className="section-head">
                  <h2 className="section-title">最近动态</h2>
                  <Link href="/moments" className="section-more">查看全部 →</Link>
                </div>
                <div className="card" style={{ padding: '6px 18px' }}>
                  {moments.map((m) => (
                    <div key={m.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                      <p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap' }}>{m.content}</p>
                      <span className="faint" style={{ fontSize: 12 }}>{formatDate(m.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="stack" style={{ position: 'sticky', top: 'calc(var(--header-h) + 20px)' }}>
            {hotPosts.length > 0 && (
              <div className="card" style={{ padding: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 12px', color: 'var(--text-strong)' }}>热门文章</h3>
                <div className="stack" style={{ gap: 12 }}>
                  {hotPosts.map((p, i) => (
                    <Link key={p.id} href={`/blog/${p.slug}`} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13 }}>
                      <span style={{
                        width: 22, height: 22, flexShrink: 0, display: 'grid', placeItems: 'center',
                        borderRadius: 6, fontSize: 11, fontWeight: 600,
                        background: i < 3 ? 'var(--brand-soft)' : 'var(--surface-2)',
                        color: i < 3 ? 'var(--brand)' : 'var(--text-muted)',
                        border: i < 3 ? '1px solid var(--brand-line)' : '1px solid var(--border)',
                      }}>
                        {i + 1}
                      </span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <BlogSidebar />
          </aside>
        </div>
      </div>
    </>
  )
}
