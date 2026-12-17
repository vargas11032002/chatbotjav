import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import pg from 'pg'
import { BufferJSON } from '@whiskeysockets/baileys'

dotenv.config()
const { Pool } = pg

const databaseUrl = process.env.DATABASE_URL
const sessionId = process.env.SESSION_ID || 'jav-bot'
const authDir = 'auth_info'

if (!databaseUrl) {
  console.error('Falta DATABASE_URL en .env')
  process.exit(1)
}
if (!fs.existsSync(authDir)) {
  console.error('No existe auth_info/. Primero ejecuta npm start local y escanea el QR.')
  process.exit(1)
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: databaseUrl.includes('sslmode=') ? undefined : { rejectUnauthorized: false }
})

await pool.query(`
  CREATE TABLE IF NOT EXISTS baileys_auth (
    session_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (session_id, key)
  )
`)

const files = fs.readdirSync(authDir).filter(f => f.endsWith('.json'))
let count = 0

for (const file of files) {
  const raw = fs.readFileSync(path.join(authDir, file), 'utf8')
  const parsed = JSON.parse(raw, BufferJSON.reviver)
  const key = file === 'creds.json' ? 'creds' : file.replace(/\.json$/, '')
  await pool.query(
    `INSERT INTO baileys_auth (session_id, key, value)
     VALUES ($1, $2, $3)
     ON CONFLICT (session_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [sessionId, key, JSON.stringify(parsed, BufferJSON.replacer)]
  )
  count++
}

console.log(`✅ Migradas ${count} claves de auth_info/ a Neon (sesión: ${sessionId})`)
await pool.end()