// A reading position that could not be sent (offline, tab closed) waits in the browser and is sent on the next visit.
const pendingKey = (userId, bookId) => `reading.pending.v1.${userId}.${bookId}`

export function readPending(userId, bookId) {
  try {
    const value = JSON.parse(window.localStorage.getItem(pendingKey(userId, bookId)))
    return value && typeof value.page === 'number' ? value : null
  } catch {
    return null
  }
}

// Pass null to forget it.
export function writePending(userId, bookId, value) {
  try {
    if (value) window.localStorage.setItem(pendingKey(userId, bookId), JSON.stringify({ ...value, savedAt: Date.now() }))
    else window.localStorage.removeItem(pendingKey(userId, bookId))
  } catch {
    /* storage unavailable: the retry still works while the tab is open */
  }
}
