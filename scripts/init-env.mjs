#!/usr/bin/env node
/**
 * 初始化 .env —— 供 start.bat / dev.bat 在缺失配置时调用。
 *
 * 规则：
 *   - .env 已存在：原样保留，绝不覆盖（避免冲掉用户密钥 / OAuth 凭证）
 *   - .env 不存在：从 .env.example 复制，并自动填好本机可用的默认值：
 *       * SESSION_SECRET  → 随机 32 字节 hex
 *       * DATABASE_URL    → 本机便携版 PostgreSQL（可用参数覆盖）
 *       * GITHUB_*        → 留空，需用户自己在 GitHub 建 OAuth App 后填写
 *
 * 用法：
 *   node scripts/init-env.mjs
 *   node scripts/init-env.mjs --db postgresql://user:pwd@host:5432/blog_v2
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const envPath = join(root, '.env')
const examplePath = join(root, '.env.example')

if (existsSync(envPath)) {
  console.log('[init-env] .env exists - keeping it untouched')
  process.exit(0)
}

if (!existsSync(examplePath)) {
  console.error('[init-env] FAIL: .env.example not found, cannot bootstrap config')
  process.exit(1)
}

const dbArgIdx = process.argv.indexOf('--db')
const dbUrl = dbArgIdx >= 0 && process.argv[dbArgIdx + 1]
  ? process.argv[dbArgIdx + 1]
  : 'postgresql://blog:blog123@127.0.0.1:5432/blog_v2?schema=public'

const secret = randomBytes(32).toString('hex')

let content = readFileSync(examplePath, 'utf8')
  .replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="${dbUrl}"`)
  .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${secret}"`)
  // 站点的本机预览端口统一到 3000（脚本启动时会带 -p 覆盖，这里保持一致）
  .replace(/^NEXT_PUBLIC_SITE_URL=.*$/m, 'NEXT_PUBLIC_SITE_URL="http://localhost:3000"')
  .replace(/^SITE_URL=.*$/m, 'SITE_URL="http://localhost:3000"')

writeFileSync(envPath, content, 'utf8')

console.log('[init-env] created .env from .env.example')
console.log('[init-env]   DATABASE_URL : ' + dbUrl)
console.log('[init-env]   SESSION_SECRET: generated (' + secret.length + ' chars)')
console.log('[init-env]   GitHub OAuth : left empty - configure in .env if needed')
