import api from './api.js'

// Reading a book's PDF in the browser: the file, the reader's saved place and saved quotations.
// The same endpoints the mobile app uses, so progress and quotes are shared between them.

// The PDF itself, through the authenticated API (there is no public link to it).
export async function fetchBookPdf(bookId, onProgress) {
  const response = await api.get(`/books/${bookId}/pdf`, {
    responseType: 'arraybuffer',
    timeout: 0,
    onDownloadProgress: (event) => {
      if (onProgress && event.total) onProgress(event.loaded / event.total)
    },
  })
  return response.data
}

// null when the user has not started the book.
export async function getReadingProgress(bookId) {
  try {
    const response = await api.get(`/reading-progress/${bookId}`)
    return response.data
  } catch (error) {
    if (error?.response?.status === 404) return null
    throw error
  }
}

export async function saveReadingProgress(bookId, { currentPage, isCompleted }) {
  const response = await api.put(`/reading-progress/${bookId}`, { currentPage, isCompleted })
  return response.data
}

export async function createQuote({ bookId, text, pageNumber, note }) {
  const response = await api.post('/quotes', { bookId, text, pageNumber, note: note || undefined })
  return response.data
}

// All of the signed-in user's quotations, newest first.
export async function getQuotes() {
  const response = await api.get('/quotes')
  return response.data
}

export async function updateQuoteNote(quoteId, note) {
  const response = await api.put(`/quotes/${quoteId}`, { note: note || null })
  return response.data
}

export async function deleteQuote(quoteId) {
  await api.delete(`/quotes/${quoteId}`)
}
