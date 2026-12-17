import pg from 'pg'
import {
  initAuthCreds,
  BufferJSON,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState
} from '@whiskeysockets/baileys'
import pino from 'pino'

const { Pool } = pg

export async function useAuthState(databaseUrl, sessionId = 'jav-bot', logger = pino({ level: 'silent' })) {
  if (!databaseUrl) {
    console.log('DATABASE_URL no definida: usando archivos locales auth_info/')
    return useMultiFileAuthState('auth_info')
  }

  const pool = new Pool({
  connectionString: u.toString(), // tu URL con sslmode=verify-full
  connectionTimeoutMillis: 30000,
  keepAlive: true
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

  const credsRow = await pool.query(
    'SELECT value FROM baileys_auth WHERE session_id = $1 AND key = $2',
    [sessionId, 'creds']
  )

  let creds
  if (credsRow.rows.length) {
    creds = JSON.parse(credsRow.rows[0].value, BufferJSON.reviver)
  } else {
    creds = initAuthCreds()
    await pool.query(
      `INSERT INTO baileys_auth (session_id, key, value)
       VALUES ($1, $2, $3)
       ON CONFLICT (session_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [sessionId, 'creds', JSON.stringify(creds, BufferJSON.replacer)]
    )
  }

  const rawKeys = {
    async get(type, ids) {
      const fullKeys = ids.map(id => `${type}-${id}`)
      const res = await pool.query(
        'SELECT key, value FROM baileys_auth WHERE session_id = $1 AND key = ANY($2::text[])',
        [sessionId, fullKeys]
      )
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

        // Inserción en lote por bloques de 500 para evitar el timeout de pre-keys
        for (let i = 0; i < rows.length; i += 500) {
          const chunk = rows.slice(i, i + 500)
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
    await pool.query(
      `INSERT INTO baileys_auth (session_id, key, value)
       VALUES ($1, $2, $3)
       ON CONFLICT (session_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [sessionId, 'creds', JSON.stringify(creds, BufferJSON.replacer)]
    )
  }

  return { state: { creds, keys }, saveCreds, pool }
}