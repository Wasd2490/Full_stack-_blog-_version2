import type { NextConfig } from 'next'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: '**' },
    ],
  },
  // 历史头像/图片地址 /uploads/xxx 兼容：转到 API 读取，
  // 否则生产模式下运行时新增的文件会 404（public 静态文件是构建期扫描的）
  async rewrites() {
    return [{ source: '/uploads/:name', destination: '/api/files/:name' }]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
  env: {
    SITE_URL,
  },
}

export default nextConfig
