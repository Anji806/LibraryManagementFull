import api from './api.js'

export async function borrowBook(bookId, memberId) {
  const response = await api.post('/borrowtransactions/borrow', null, {
    params: { bookId, memberId },
  })
  return response.data
}

export async function returnBook(transactionId) {
  const response = await api.put(`/borrowtransactions/return/${transactionId}`)
  return response.data
}

// What renewing a loan would do (current and new due date, renewals used, the fine so far) or why it is not allowed.
export async function getRenewal(transactionId) {
  const response = await api.get(`/borrowtransactions/${transactionId}/renewal`)
  return response.data
}

// Extends the loan by one loan period. The same endpoint the mobile app uses, so both show the same due date.
export async function renewBook(transactionId) {
  const response = await api.post(`/borrowtransactions/${transactionId}/renew`)
  return response.data
}
