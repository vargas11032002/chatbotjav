import { askAI } from './ai.js'
import { getHistory, addMessage, clearHistory } from './memory.js'

const userLimits = new Map()
function checkRateLimit(userId) {
  const now = Date.now()
  const user = userLimits.get(userId) || { msgs: [] }
  user.msgs = user.msgs.filter(t => now - t < 60000)
  if (user.msgs.length >= 10) return false
  user.msgs.push(now)
  userLimits.set(userId, user)
  return true
}

function typingDelay(text) {
  return Math.min(4000, Math.max(1200, text.length * 35))
}

function isHumanHandoff(text) {
  const lower = text.toLowerCase()
  const keywords = [
    'cotización formal', 'cotizacion formal', 'contrato',
    'hablar con una persona', 'hablar con alguien',
    'asesor humano', 'agente humano', 'hablar con jhon'
  ]
  return keywords.some(k => lower.includes(k))
}

export async function handleMessage(sock, msg) {
  const from = msg.key.remoteJid
  if (!from) return
  if (msg.key.fromMe) return
  if (from === 'status@broadcast') return
  if (from.endsWith('@g.us')) return

  const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || ''
  if (!text.trim()) return

  if (!checkRateLimit(from)) {
    await sock.sendMessage(from, { text: 'Está escribiendo muy rápido. Espere un momento y vuelva a intentar.' })
    return
  }

  const cmd = text.trim().toLowerCase()
  if (cmd === '/ping') {
    await sock.sendMessage(from, { text: 'pong' })
    return
  }
  if (cmd === '/reset') {
    clearHistory(from)
    await sock.sendMessage(from, { text: 'Conversación reiniciada.' })
    return
  }

  try { await sock.readMessages([msg.key]) } catch {}
  try { await sock.sendPresenceUpdate('composing', from) } catch {}

  if (isHumanHandoff(text)) {
    const reply = 'Ahora lo va a atender nuestro fundador Jhon Alexander Vargas.'
    await new Promise(r => setTimeout(r, 800))
    await sock.sendMessage(from, { text: reply })
    try { await sock.sendPresenceUpdate('paused', from) } catch {}
    return
  }

  const history = getHistory(from)
  const messages = [...history, { role: 'user', content: text }]

  let reply
  try {
    reply = await askAI(messages)
  } catch (err) {
    console.error('Error Groq:', err.message)
    reply = 'Disculpe, tuve un problema técnico. En un momento lo atiende nuestro fundador Jhon Alexander Vargas.'
  }

  addMessage(from, 'user', text)
  addMessage(from, 'assistant', reply)

  await new Promise(r => setTimeout(r, typingDelay(reply)))
  await sock.sendMessage(from, { text: reply })
  try { await sock.sendPresenceUpdate('paused', from) } catch {}
}