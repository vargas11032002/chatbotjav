const MAX_HISTORY = 10
const MAX_CHATS = 500
const store = new Map()

export function getHistory(chatId) {
  return store.get(chatId) || []
}

export function addMessage(chatId, role, content) {
  const history = store.get(chatId) || []
  history.push({ role, content })
  while (history.length > MAX_HISTORY) history.shift()
  store.set(chatId, history)
  if (store.size > MAX_CHATS) {
    const firstKey = store.keys().next().value
    store.delete(firstKey)
  }
}

export function clearHistory(chatId) {
  store.delete(chatId)
}

export function getMemoryStats() {
  return { chats: store.size, maxChats: MAX_CHATS }
}