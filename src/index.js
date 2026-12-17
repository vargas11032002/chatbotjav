import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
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

// Servidor HTTP mínimo para Koyeb y UptimeRobot
const PORT = process.env.PORT || 8000
http.createServer((req, res) => {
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
  const { state, saveCreds } = await useAuthState(process.env.DATABASE_URL, SESSION_ID, logger)
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    // Evita el timeout de 20s de AwaitingInitialSync en Baileys 7.x
    shouldSyncHistoryMessage: ({ syncType }) => syncType !== 2
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\nEscanea este QR con WhatsApp (Dispositivos vinculados):\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      isConnected = true
      reconnectAttempts = 0
      console.log('Bot conectado a WhatsApp')
    }
    if (connection === 'close') {
      isConnected = false
      const statusCode = lastDisconnect?.error?.output?.statusCode
      const loggedOut = statusCode === DisconnectReason.loggedOut
      if (loggedOut) {
        console.log('Sesión cerrada. Borra la tabla baileys_auth en Neon y vuelve a escanear el QR.')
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