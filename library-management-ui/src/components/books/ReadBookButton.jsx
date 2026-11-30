import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getBookPdfInfo } from '../../services/bookFileService.js'
import { getReadingProgress } from '../../services/readingService.js'

// "Read book" / "Continue reading" for a book that has a PDF. Shows a short note instead when it has none
// (`showMissing`), and nothing while it is still checking.
export function ReadBookButton({ bookId, showMissing = false, className = 'primary-button' }) {
  const fetchInfo = useCallback(() => getBookPdfInfo(bookId), [bookId])
  const info = useApiResource(fetchInfo, 'Could not check for a reading copy.')
  const fetchProgress = useCallback(() => getReadingProgress(bookId).catch(() => null), [bookId])
  const progress = useApiResource(fetchProgress, 'Could not load your progress.')

  if (info.loading || info.error) return null

  if (!info.data?.hasPdf) {
    return showMissing ? <p className="muted-note">The complete text of this book isn&apos;t available to read yet.</p> : null
  }

  const saved = progress.data
  const label = saved?.isCompleted ? 'Read again' : saved ? `Continue reading · page ${saved.currentPage}` : 'Read book'

  return (
    <Link className={className} to={`/books/${bookId}/read`}>
      {label}
    </Link>
  )
}
