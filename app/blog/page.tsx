import type { Metadata } from 'next'
import Link from 'next/link'
import { prisma } from '@/lib/db'
import { PostCard } from '@/components/PostCard'
import { Pager } from '@/components/Pager'
import { BlogSidebar } from '@/components/BlogSidebar'
import { siteUrl, parsePage } from '@/lib/utils'

export const revalidate = 60

export const metadata: Metadata = {
  title: '全部文章',
  description: '按发布时间与热度浏览全部文章',
  alternates: { canonical: siteUrl('/blog') },
  openGraph: { title: '全部文章', url: siteUrl('/blog') },
}

const PAGE_SIZE = 5

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string; sort?: string }> }) {
  const sp = await searchParams
  const page = parsePage(sp.page)
  const sort = sp.sort === 'hot' ? 'hot' : 'new'

  const where = { status: 'PUBLISHED' as const }
  const orderBy: any = sort === 'hot'
    ? [{ viewCount: 'desc' as const }, { publishedAt: 'desc' as const }]
    : [{ publishedAt: 'desc' as const }, { id: 'desc' as const }]

  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, title: true, slug: true, excerpt: true, publishedAt: true,
        viewCount: true, likeCount: true, commentCount: true, wordCount: true, pinned: true,
        category: { select: { name: true, slug: true } },
        author: { select: { nick: true, avatar: true } },
        tags: { select: { tag: { select: { name: true, slug: true } } } },
      },
    }),
  ])

  return (
    <div className="container-site page">
      <div className="section-head">
        <h1 className="page-title">全部文章 <span className="muted" style={{ fontSize: 14, fontWeight: 400 }}>{total} 篇</span></h1>
        <div style={{ display: 'flex', gap: 6 }}>
          <Link href="/blog?sort=new" className={`btn btn-sm ${sort === 'new' ? 'btn-primary' : ''}`}>最新</Link>
          <Link href="/blog?sort=hot" className={`btn btn-sm ${sort === 'hot' ? 'btn-primary' : ''}`}>最热</Link>
        </div>
      </div>

      <div className="grid-two">
        <div className="stack">
          {posts.length === 0 && (
            <div className="card" style={{ padding: 40, textAlign: 'center' }}>
              <p className="muted">暂无文章</p>
            </div>
          )}
          {posts.map((p, i) => (
            <PostCard key={p.id} index={i} post={{ ...p, tags: p.tags.map((t) => t.tag) }} />
          ))}
          <Pager page={page} totalPages={Math.ceil(total / PAGE_SIZE)} basePath="/blog" query={{ sort }} />
        </div>
        <BlogSidebar />
      </div>
    </div>
  )
}
