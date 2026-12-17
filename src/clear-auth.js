import dns from 'node:dns'
dns.setDefaultResultOrder('ipv4first')
import dotenv from 'dotenv'
import pg from 'pg'

dotenv.config()
const { Pool } = pg
const raw = process.env.DATABASE_URL
if (!raw) { console.error('Falta DATABASE_URL en .env'); process.exit(1) }

const u = new URL(raw)
u.hostname = u.hostname.replace('-pooler', '')
u.searchParams.delete('sslmode')
u.searchParams.delete('channel_binding')

const pool = new Pool({
  connectionString: u.toString(),
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000
})

const sid = process.env.SESSION_ID || 'jav-bot'
try {
  const r = await pool.query('DELETE FROM baileys_auth WHERE session_id = $1', [sid])
  console.log('Filas borradas:', r.rowCount)
} catch (e) {
  console.log('Aviso:', e.message)
}
await pool.end()