import api from './api.js'

// The complete PDF (reading copy) of a book. Staff upload, replace, disable and remove it;
// the mobile app reads it through the authenticated download.

export async function getBookPdfInfo(bookId) {
  const response = await api.get(`/books/${bookId}/pdf/info`)
  return response.data
}

// First upload (POST, refused if the book already has one) or replacement (PUT, refused if it has none).
export async function uploadBookPdf(bookId, file, { replace = false, onProgress } = {}) {
  const form = new FormData()
  form.append('file', file)

  const response = await api.request({
    url: `/books/${bookId}/pdf`,
    method: replace ? 'put' : 'post',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' },
    // Large books take a while; the default timeout would cut them off.
    timeout: 0,
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100))
    },
  })
  return response.data
}

export async function setBookPdfEnabled(bookId, isEnabled) {
  const response = await api.patch(`/books/${bookId}/pdf`, { isEnabled })
  return response.data
}

export async function deleteBookPdf(bookId) {
  await api.delete(`/books/${bookId}/pdf`)
}
