import dns from 'node:dns'
dns.setDefaultResultOrder('ipv4first')
import pg from 'pg'
import {
  initAuthCreds,
  BufferJSON,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState
} from '@whiskeysockets/baileys'
import pino from 'pino'

const { Pool } = pg

function buildUrl(raw, direct = false) {
  const u = new URL(raw)
  if (direct) u.hostname = u.hostname.replace('-pooler', '')
  u.searchParams.delete('sslmode')
  u.searchParams.delete('channel_binding')
  u.searchParams.delete('connect_timeout')
  return u.toString()
}

function makePool(raw, direct = false) {
  return new Pool({
    connectionString: buildUrl(raw, direct),
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000
  })
}

async function withRetry(fn, tries = 5, delayMs = 1500) {
  let lastErr
  for (let i = 1; i <= tries; i++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      console.warn(`Neon intento ${i}/${tries} falló: ${err.message}`)
      if (i < tries) await new Promise(r => setTimeout(r, delayMs * i))
    }
  }
  throw lastErr
}

export async function useAuthState(databaseUrl, sessionId = 'jav-bot', logger = pino({ level: 'silent' })) {
  if (!databaseUrl) {
    console.log('DATABASE_URL no definida: usando archivos locales auth_info/')
    return useMultiFileAuthState('auth_info')
  }

  let pool = makePool(databaseUrl, false)

  async function connectAndInit() {
    await withRetry(() => pool.query(`
      CREATE TABLE IF NOT EXISTS baileys_auth (
        session_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (session_id, key)
      )
    `))

    return withRetry(() => pool.query(
      'SELECT value FROM baileys_auth WHERE session_id = $1 AND key = $2',
      [sessionId, 'creds']
    ))
  }

  let credsRow
  try {
    credsRow = await connectAndInit()
  } catch (err) {
    const code = err.code || err.cause?.code
    if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
      console.warn('Pooler falló. Probando host directo de Neon...')
      await pool.end().catch(() => {})
      pool = makePool(databaseUrl, true)
      credsRow = await connectAndInit()
    } else {
      throw err
    }
  }

  pool.on('error', err => {
    console.error('Error en pool de Neon:', err.message)
  })

  let creds
  if (credsRow.rows.length) {
    creds = JSON.parse(credsRow.rows[0].value, BufferJSON.reviver)
  } else {
    creds = initAuthCreds()
    await withRetry(() => pool.query(
      `INSERT INTO baileys_auth (session_id, key, value)
       VALUES ($1, $2, $3)
       ON CONFLICT (session_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [sessionId, 'creds', JSON.stringify(creds, BufferJSON.replacer)]
    ))
  }

  const rawKeys = {
    async get(type, ids) {
      const fullKeys = ids.map(id => `${type}-${id}`)
      const res = await withRetry(() => pool.query(
        'SELECT key, value FROM baileys_auth WHERE session_id = $1 AND key = ANY($2::text[])',
        [sessionId, fullKeys]
      ))
      const data = {}
      for (const row of res.rows) {
        const id = row.key.slice(type.length + 1)
        data[id] = JSON.parse(row.value, BufferJSON.reviver)
      }
      return data
    },

    async set(data) {
      const rows = []
      const deletes = []

      for (const [type, idsObj] of Object.entries(data)) {
        for (const [id, val] of Object.entries(idsObj)) {
          const fullKey = `${type}-${id}`
          if (val === null || val === undefined) {
            deletes.push(fullKey)
          } else {
            rows.push([sessionId, fullKey, JSON.stringify(val, BufferJSON.replacer)])
          }
        }
      }

      if (!rows.length && !deletes.length) return

      const client = await pool.connect()
      try {
        await client.query('BEGIN')

        if (deletes.length) {
          await client.query(
            'DELETE FROM baileys_auth WHERE session_id = $1 AND key = ANY($2::text[])',
            [sessionId, deletes]
          )
        }

        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200)
          const placeholders = chunk.map((_, idx) => `($${idx * 3 + 1}, $${idx * 3 + 2}, $${idx * 3 + 3})`).join(',')
          const values = chunk.flat()
          await client.query(
            `INSERT INTO baileys_auth (session_id, key, value)
             VALUES ${placeholders}
             ON CONFLICT (session_id, key) DO UPDATE
             SET value = EXCLUDED.value, updated_at = NOW()`,
            values
          )
        }

        await client.query('COMMIT')
      } catch (e) {
        await client.query('ROLLBACK')
        throw e
      } finally {
        client.release()
      }
    },

    async clear() {
      await pool.query(
        'DELETE FROM baileys_auth WHERE session_id = $1',
        [sessionId]
      )
    }
  }

  const keys = makeCacheableSignalKeyStore(rawKeys, logger)

  const saveCreds = async () => {
    await withRetry(() => pool.query(
      `INSERT INTO baileys_auth (session_id, key, value)
       VALUES ($1, $2, $3)
       ON CONFLICT (session_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [sessionId, 'creds', JSON.stringify(creds, BufferJSON.replacer)]
    ))
  }

  return { state: { creds, keys }, saveCreds, pool }
}
