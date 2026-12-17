import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import dotenv from 'dotenv'
import { askAI } from './ai.js'

dotenv.config()

if (!process.env.GROQ_API_KEY) {
  console.error('Falta GROQ_API_KEY en .env')
  process.exit(1)
}

const rl = readline.createInterface({ input: stdin, output: stdout })
console.log('Modo prueba: chatea con el bot sin WhatsApp.')
console.log('Escribe "salir" para terminar.')
console.log('')

const history = []
while (true) {
  const input = await rl.question('Tu: ')
  if (input.trim().toLowerCase() === 'salir') break
  if (!input.trim()) continue
  history.push({ role: 'user', content: input })
  try {
    const reply = await askAI(history)
    history.push({ role: 'assistant', content: reply })
    console.log(`Bot: ${reply}`)
    console.log('')
  } catch (err) {
    console.error('Error:', err.message)
  }
}
rl.close()