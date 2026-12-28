import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState, PageHeader, ResourceView } from '../../components/ui/PageParts.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useInfiniteBooks } from '../../hooks/useInfiniteBooks.js'
import { useSingleFlight } from '../../hooks/useSingleFlight.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiErrorMessage } from '../../services/api.js'
import { getBooksPage } from '../../services/bookService.js'
import { borrowBook } from '../../services/borrowingService.js'
import { getMyAvailabilityNotices, requestAvailabilityNotice } from '../../services/availabilityService.js'
import { Modal } from '../../components/ui/Modal.jsx'
import { BookPreview } from '../../components/books/BookPreview.jsx'
import { handleTableKeyDown } from '../../utils/keyboard.js'
import { PERMISSIONS, ROLES, hasPermission } from '../../utils/roles.js'
import { getBookPreviewContent } from '../../data/bookPreviewContent.js'
import { BookCatalogDetails } from '../../components/books/BookCatalogDetails.jsx'

export function BookCatalog() {
  const { role, user } = useAuth()
  const toast = useToast()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [allTitles, setAllTitles] = useState([])
  const [focused, setFocused] = useState(false)
  const [slide, setSlide] = useState(0)
  const [borrowingId, setBorrowingId] = useState(null)
  const [detailsBook, setDetailsBook] = useState(null)
  const [previewBook, setPreviewBook] = useState(null)
  // Books this member asked to be emailed about, and the one being saved.
  const [waitingIds, setWaitingIds] = useState(() => new Set())
  const [notifyingId, setNotifyingId] = useState(null)

  useEffect(() => {
    if (role !== ROLES.MEMBER) return undefined
    let active = true
    getMyAvailabilityNotices()
      .then((requests) => {
        if (active) setWaitingIds(new Set(requests.filter((r) => r.status === 'Waiting').map((r) => r.bookId)))
      })
      .catch(() => { /* the button simply starts enabled */ })
    return () => { active = false }
  }, [role])

  // Titles of a few available books, loaded once, for the scrolling search-bar ticker.
  useEffect(() => {
    let active = true
    getBooksPage({ pageSize: 30, availableOnly: true })
      .then(({ items }) => {
        if (active) setAllTitles([...new Set(items.map((b) => b.title))])
      })
      .catch(() => { /* the ticker is optional */ })
    return () => { active = false }
  }, [])

  // Roll the ticker up one title every few seconds.
  useEffect(() => {
    if (allTitles.length < 2) return undefined
    const timer = setInterval(() => setSlide((s) => (s >= allTitles.length ? s : s + 1)), 2500)
    return () => clearInterval(timer)
  }, [allTitles.length])

  // Search as you type: the server is queried shortly after each keystroke (adding or deleting
  // characters), and an empty box shows the whole catalog again.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 250)
    return () => clearTimeout(timer)
  }, [input])

  const books = useInfiniteBooks(query)

  // Load the next page when the sentinel below the table scrolls near the viewport.
  // The observer is recreated after each page so a still-visible sentinel keeps loading.
  const sentinelRef = useRef(null)
  const { hasMore, loading, loadingMore, moreError, loadMore } = books
  const itemCount = books.items.length
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || loading || loadingMore || moreError) return undefined
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) loadMore() },
      { rootMargin: '300px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading, loadingMore, moreError, itemCount, loadMore])

  function handleSearch(event) {
    event.preventDefault()
    setQuery(input.trim())
  }

  const handleBorrow = useSingleFlight(borrow)

  async function borrow(book) {
    setBorrowingId(book.bookId)
    try {
      await borrowBook(book.bookId, user.userId)
      toast.success(`You borrowed "${book.title}".`)
      setDetailsBook(null)
      setPreviewBook(null)
      books.refresh()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The book could not be borrowed.'))
    } finally {
      setBorrowingId(null)
    }
  }

  async function notifyWhenAvailable(book) {
    setNotifyingId(book.bookId)
    try {
      await requestAvailabilityNotice(book.bookId)
      setWaitingIds((current) => new Set(current).add(book.bookId))
      toast.success(`We'll email you when "${book.title}" is available.`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The request could not be saved.'))
    } finally {
      setNotifyingId(null)
    }
  }

  const canManage = hasPermission(role, PERMISSIONS.MANAGE_BOOKS)

  return (
    <>
      <PageHeader
        title="Book catalog"
        description="Search and browse books held by the library."
        actions={
          canManage && (
            <Link className="primary-button" to="/books/manage">Manage books</Link>
          )
        }
      />
      <form className="toolbar" onSubmit={handleSearch} role="search">
        <div className="search-suggest">
          <input
            type="search"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={allTitles.length && !focused ? '' : 'Search by title, author, category or year...'}
            aria-label="Search books by title, author, category or year"
          />
          {allTitles.length > 0 && !focused && !input && (
            <div className="search-ticker" aria-hidden="true">
              <span className="search-ticker-label">Explore the</span>
              <div className="search-ticker-window">
                <div
                  className="search-ticker-track"
                  style={{
                    transform: `translateY(-${slide * 40}px)`,
                    transition: slide === 0 ? 'none' : undefined,
                  }}
                  onTransitionEnd={() => { if (slide >= allTitles.length) setSlide(0) }}
                >
                  {/* the first title is repeated so the roll loops without a jump */}
                  {[...allTitles, allTitles[0]].map((title, i) => (
                    <strong className="search-ticker-item" key={i}>&ldquo;{title}&rdquo;</strong>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        <button className="primary-button" type="submit">Search</button>
        {query && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => { setInput(''); setQuery('') }}
          >
            Clear
          </button>
        )}
      </form>
      <ResourceView
        resource={{ loading: books.loading, error: books.error, reload: books.retry }}
        isEmpty={!books.items.length}
        empty={
          <EmptyState
            title={query ? 'No matching books' : 'No books yet'}
            message={query ? `Nothing matched "${query}".` : 'The catalog is empty.'}
          />
        }
      >
        <div className="table-wrap" aria-busy={books.searching} style={books.searching ? { opacity: 0.6 } : undefined}>
          <table className="data-table" aria-label="Book catalog" onKeyDown={handleTableKeyDown}>
            <thead>
              <tr>
                <th>Title</th>
                <th>Author</th>
                <th>Category</th>
                <th>ISBN</th>
                <th>Year</th>
                <th>Availability</th>
              </tr>
            </thead>
            <tbody>
              {books.items.map((book) => (
                <tr key={book.bookId}>
                  <td data-label="Title">
                    <button
                      className="book-title-button"
                      type="button"
                      onClick={() => setDetailsBook(book)}
                      aria-label={`View book details for ${book.title}`}
                    >
                      <strong>{book.title}</strong>
                      <span>View book details</span>
                    </button>
                  </td>
                  <td data-label="Author">{getBookPreviewContent(book)?.author ?? book.authorName}</td>
                  <td data-label="Category">{book.categoryName}</td>
                  <td data-label="ISBN">
                    <span style={{ fontFamily: 'monospace', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      {book.isbn}
                    </span>
                  </td>
                  <td data-label="Year">{book.publishedYear}</td>
                  <td data-label="Availability">
                    <span className={`badge ${book.availableCopies > 0 ? 'badge-active' : 'badge-neutral'}`}>
                      {book.availableCopies}/{book.totalCopies} avail.
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div ref={sentinelRef} className="catalog-more" aria-live="polite">
          {loadingMore && <LoadingState label="Loading more books..." />}
          {moreError && <ErrorState message={moreError} onRetry={books.retry} />}
          {!hasMore && !books.searching && <p className="catalog-end">You've reached the end of the catalog.</p>}
        </div>
      </ResourceView>
      {detailsBook && (
        <Modal
          title="Book details"
          onClose={() => setDetailsBook(null)}
        >
          <BookCatalogDetails
            book={detailsBook}
            canBorrow={role === ROLES.MEMBER}
            borrowing={borrowingId === detailsBook.bookId}
            onBorrow={() => handleBorrow(detailsBook)}
            onNotify={() => notifyWhenAvailable(detailsBook)}
            notifying={notifyingId === detailsBook.bookId}
            waiting={waitingIds.has(detailsBook.bookId)}
            onPreview={() => {
              setPreviewBook(detailsBook)
              setDetailsBook(null)
            }}
          />
        </Modal>
      )}
      {previewBook && (
        <Modal
          title="Book preview"
          onClose={() => setPreviewBook(null)}
        >
          <BookPreview
            key={previewBook.bookId}
            book={previewBook}
          />
        </Modal>
      )}
    </>
  )
}

