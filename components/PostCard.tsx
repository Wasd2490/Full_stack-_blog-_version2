import Link from 'next/link'
import { formatDate, readingTime } from '@/lib/utils'

export type PostCardData = {
  id: number
  title: string
  slug: string
  excerpt: string | null
  publishedAt: Date | null
  viewCount: number
  likeCount: number
  commentCount: number
  wordCount: number
  pinned?: boolean
  category?: { name: string; slug: string } | null
  author?: { nick: string; avatar: string | null } | null
  tags?: { name: string; slug: string }[]
}

export function PostCard({ post, showEdit = false, index = 0 }: {
  post: PostCardData
  showEdit?: boolean
  index?: number
}) {
  return (
    <article className="card post-card reveal" style={{ animationDelay: `${Math.min(index, 8) * 0.04}s` }}>
      <div className="post-meta">
        {post.pinned && <span className="badge badge-warn">置顶</span>}
        {post.category && (
          <Link href={`/category/${post.category.slug}`} className="tag-chip">{post.category.name}</Link>
        )}
        <time dateTime={post.publishedAt?.toISOString()}>{formatDate(post.publishedAt)}</time>
        <span className="dot">·</span>
        <span>约 {readingTime(post.wordCount)} 分钟</span>
      </div>

      <h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3>

      {post.excerpt && <p className="post-excerpt">{post.excerpt}</p>}

      <div className="post-footer">
        {post.author && <span>{post.author.nick}</span>}
        <span className="dot">·</span>
        <span>{post.viewCount} 阅读</span>
        <span className="dot">·</span>
        <span>{post.likeCount} 赞</span>
        <span className="dot">·</span>
        <span>{post.commentCount} 评论</span>
        {post.tags && post.tags.slice(0, 3).map((t) => (
          <Link key={t.slug} href={`/tag/${t.slug}`} className="tag-chip">#{t.name}</Link>
        ))}
        {showEdit && (
          <Link href={`/admin/posts/${post.id}/edit`} style={{ marginLeft: 'auto', color: 'var(--brand)' }}>
            编辑
          </Link>
        )}
      </div>
    </article>
  )
}
