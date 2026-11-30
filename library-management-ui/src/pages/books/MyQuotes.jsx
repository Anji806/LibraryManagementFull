import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, PageHeader, ResourceView } from '../../components/ui/PageParts.jsx'
import { ConfirmDialog } from '../../components/ui/Modal.jsx'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiErrorMessage } from '../../services/api.js'
import { deleteQuote, getQuotes, updateQuoteNote } from '../../services/readingService.js'

function QuoteCard({ quote, onChanged }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(quote.note ?? '')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function saveNote() {
    setBusy(true)
    try {
      await updateQuoteNote(quote.quoteId, note.trim())
      toast.success('Note saved.')
      setEditing(false)
      onChanged()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not save the note.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await deleteQuote(quote.quoteId)
      toast.success('Quote deleted.')
      onChanged()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not delete the quote.'))
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  const openAt = quote.pageNumber ? `/books/${quote.bookId}/read?page=${quote.pageNumber}` : `/books/${quote.bookId}/read`

  return (
    <article className="quote-card">
      <blockquote>“{quote.text}”</blockquote>
      <p className="quote-source">
        <Link to={`/books/${quote.bookId}`}>{quote.bookTitle}</Link> · {quote.authorName}
        {quote.pageNumber ? ` · page ${quote.pageNumber}` : ''} · {new Date(quote.createdAt).toLocaleDateString()}
      </p>

      {editing ? (
        <div className="quote-note-edit">
          <textarea aria-label="Note" rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="quote-actions">
            <button className="primary-button small" type="button" onClick={saveNote} disabled={busy}>Save note</button>
            <button className="secondary-button small" type="button" onClick={() => { setNote(quote.note ?? ''); setEditing(false) }} disabled={busy}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          {quote.note && <p className="quote-note">{quote.note}</p>}
          <div className="quote-actions">
            <Link className="secondary-button small" to={openAt}>Open in book</Link>
            <button className="secondary-button small" type="button" onClick={() => setEditing(true)}>{quote.note ? 'Edit note' : 'Add note'}</button>
            <button className="secondary-button small" type="button" onClick={() => setConfirmDelete(true)}>Delete</button>
          </div>
        </>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this quote?"
          message="This removes the saved quotation. The book is not affected."
          confirmLabel="Delete"
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </article>
  )
}

export function MyQuotes() {
  const quotes = useApiResource(getQuotes, 'Could not load your quotes.')
  const [search, setSearch] = useState('')

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase()
    const all = quotes.data ?? []
    if (!term) return all
    return all.filter((q) => [q.text, q.note, q.bookTitle, q.authorName].some((field) => field?.toLowerCase().includes(term)))
  }, [quotes.data, search])

  return (
    <>
      <PageHeader title="My quotes" description="Passages you saved while reading." />
      <ResourceView
        resource={quotes}
        isEmpty={!quotes.data?.length}
        empty={<EmptyState title="No quotes yet" message="Select text while reading a book and choose Save quote." action={<Link className="primary-button" to="/books">Browse books</Link>} />}
      >
        <input
          className="quote-search"
          type="search"
          placeholder="Search quotes, notes or books"
          aria-label="Search quotes"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {shown.length === 0 && <p className="muted-note">No quotes match your search.</p>}
        <div className="quote-list">
          {shown.map((quote) => <QuoteCard key={quote.quoteId} quote={quote} onChanged={quotes.reload} />)}
        </div>
      </ResourceView>
    </>
  )
}
