import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PdfReader } from '../../components/books/PdfReader.jsx'
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/PageParts.jsx'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useAuth } from '../../hooks/useAuth.js'
import { getApiErrorMessage } from '../../services/api.js'
import { getBookPdfInfo } from '../../services/bookFileService.js'
import { getBookById } from '../../services/bookService.js'
import { fetchBookPdf, getReadingProgress } from '../../services/readingService.js'
import { readPending } from '../../utils/pendingReading.js'

// /books/:id/read: opens the complete PDF of a book where the reader left off (or at ?page=N).
export function BookReader() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const bookId = Number(id)

  const fetchBook = useCallback(() => getBookById(bookId), [bookId])
  const book = useApiResource(fetchBook, 'Could not load this book.')
  const fetchInfo = useCallback(() => getBookPdfInfo(bookId), [bookId])
  const info = useApiResource(fetchInfo, 'Could not load the reading copy.')
  const fetchProgress = useCallback(() => getReadingProgress(bookId), [bookId])
  const progress = useApiResource(fetchProgress, 'Could not load your reading progress.')

  const [file, setFile] = useState({ status: 'idle', data: null, fraction: 0, error: '' })
  const [attempt, setAttempt] = useState(0)

  const hasPdf = Boolean(info.data?.hasPdf)
  const version = info.data?.version

  // Download the PDF once we know the book has one.
  useEffect(() => {
    if (!hasPdf) return undefined
    let cancelled = false
    // Back to "loading" for a retry (deferred a tick: state is not set synchronously inside the effect).
    queueMicrotask(() => {
      if (!cancelled) setFile({ status: 'loading', data: null, fraction: 0, error: '' })
    })
    fetchBookPdf(bookId, (fraction) => {
      if (!cancelled) setFile((current) => ({ ...current, fraction }))
    })
      .then((data) => { if (!cancelled) setFile({ status: 'ready', data, fraction: 1, error: '' }) })
      .catch((error) => {
        if (!cancelled) setFile({ status: 'error', data: null, fraction: 0, error: getApiErrorMessage(error, 'The book could not be downloaded.') })
      })
    return () => { cancelled = true }
  }, [bookId, hasPdf, version, attempt])

  const title = book.data?.title ?? 'Reading'
  const back = <Link className="secondary-button" to={`/books/${bookId}`}>← Back to the book</Link>

  if (info.loading || book.loading || progress.loading) {
    return (<><PageHeader title={title} actions={back} /><LoadingState label="Opening the book..." /></>)
  }
  if (info.error || book.error || progress.error) {
    return (
      <>
        <PageHeader title={title} actions={back} />
        <ErrorState message={info.error || book.error || progress.error} onRetry={() => { info.reload(); book.reload(); progress.reload() }} />
      </>
    )
  }
  if (!hasPdf) {
    return (
      <>
        <PageHeader title={title} actions={back} />
        <EmptyState title="No reading copy yet" message="The complete text of this book isn't available in the library yet." />
      </>
    )
  }
  if (file.status === 'error') {
    return (<><PageHeader title={title} actions={back} /><ErrorState message={file.error} onRetry={() => setAttempt((n) => n + 1)} /></>)
  }
  if (file.status !== 'ready') {
    return (
      <>
        <PageHeader title={title} actions={back} />
        <LoadingState label={file.fraction > 0 ? `Downloading the book… ${Math.round(file.fraction * 100)}%` : 'Downloading the book…'} />
      </>
    )
  }

  // Open at: a quote's page, else the newest of the unsent and the saved position, else page 1.
  const saved = progress.data
  const pending = readPending(user.userId, bookId)
  const serverTime = saved ? new Date(saved.lastReadAt).getTime() : 0
  const requested = Number.parseInt(params.get('page') ?? '', 10)
  const startPage = Number.isFinite(requested) && requested > 0
    ? requested
    : pending && pending.savedAt >= serverTime ? pending.page : saved?.currentPage ?? 1

  return (
    <>
      <PageHeader
        title={title}
        description={book.data?.authorName}
        actions={back}
      />
      <PdfReader
        key={`${bookId}-${version}`}
        bookId={bookId}
        userId={user.userId}
        data={file.data}
        startPage={startPage}
        initiallyCompleted={Boolean(saved?.isCompleted ?? pending?.isCompleted)}
      />
    </>
  )
}
