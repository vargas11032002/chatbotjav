import dns from 'node:dns'
dns.setDefaultResultOrder('ipv4first')
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} from '@whiskeysockets/baileys'
import pino from 'pino'
import QRCode from 'qrcode'
import dotenv from 'dotenv'
import http from 'node:http'
import { handleMessage } from './handler.js'
import { useAuthState } from './auth-neon.js'

dotenv.config()

if (!process.env.GROQ_API_KEY) {
  console.error('Falta GROQ_API_KEY en .env')
  process.exit(1)
}

const logger = pino({ level: process.env.LOG_LEVEL || 'info' })
const SESSION_ID = process.env.SESSION_ID || 'jav-bot'
let reconnectAttempts = 0
let isConnected = false
let qrSvg = null

const PORT = process.env.PORT || 8000
http.createServer((req, res) => {
  if (req.url === '/qr') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    if (qrSvg) {
      res.end(`<!doctype html><html><head><meta charset="utf-8"><title>QR WhatsApp</title>
        <style>body{font-family:sans-serif;display:flex;flex-direction:column;align-items:center;padding:40px;background:#fff;color:#000}svg{width:320px;height:320px}</style>
        </head><body><h2>Escanea este QR con WhatsApp (Dispositivos vinculados)</h2>${qrSvg}<p>Actualiza esta página si el QR expira.</p></body></html>`)
    } else {
      res.end('<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family:sans-serif;padding:40px"><h2>QR no disponible</h2><p>El bot ya está conectado o aún no ha generado un QR. Revisa <a href="/">/</a>.</p></body></html>')
    }
    return
  }

  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({
    status: 'ok',
    service: 'J.A.V. Dev Group Bot',
    whatsapp: isConnected
  }))
}).listen(PORT, '0.0.0.0', () => {
  console.log(`Health server escuchando en puerto ${PORT}`)
})

async function start() {
  let state, saveCreds
  try {
    const auth = await useAuthState(process.env.DATABASE_URL, SESSION_ID, logger)
    state = auth.state
    saveCreds = auth.saveCreds
  } catch (err) {
    console.error('No se pudo conectar a Neon:', err.message)
    console.log('Reintentando en 10s...')
    setTimeout(start, 10000)
    return
  }

  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: ({ syncType }) => syncType !== 2
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrSvg = await QRCode.toString(qr, { type: 'svg' })
      console.log('QR generado: abre /qr en el navegador para escanearlo')
    }
    if (connection === 'open') {
      isConnected = true
      qrSvg = null
      reconnectAttempts = 0
      console.log('Bot conectado a WhatsApp')
    }
    if (connection === 'close') {
      isConnected = false
      const statusCode = lastDisconnect?.error?.output?.statusCode
      const loggedOut = statusCode === DisconnectReason.loggedOut
      if (loggedOut) {
        console.log('Sesión cerrada. Borra la sesión en Neon y vuelve a escanear.')
        process.exit(1)
      }
      reconnectAttempts++
      const wait = Math.min(30000, 2000 * reconnectAttempts)
      console.log(`Conexión cerrada (${statusCode}). Reconectando en ${wait / 1000}s...`)
      setTimeout(start, wait)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg)
      } catch (err) {
        console.error('Error manejando mensaje:', err)
      }
    }
  })
}

start().catch(err => {
  console.error('Error fatal:', err)
  process.exit(1)
})
