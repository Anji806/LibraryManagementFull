import { useCallback, useState } from 'react'
import { Modal } from '../ui/Modal.jsx'
import { FormError, ResourceView } from '../ui/PageParts.jsx'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiErrorMessage } from '../../services/api.js'
import { deleteBookPdf, getBookPdfInfo, setBookPdfEnabled, uploadBookPdf } from '../../services/bookFileService.js'

const MAX_MB = 100

function formatSize(bytes) {
  if (!bytes) return '0 KB'
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

// Upload, replace, disable or remove the complete PDF of one existing book. Used from Manage books.
export function BookPdfModal({ book, canRemove, onClose }) {
  const toast = useToast()
  const fetchInfo = useCallback(() => getBookPdfInfo(book.bookId), [book.bookId])
  const info = useApiResource(fetchInfo, 'Could not load the PDF details.')

  const [file, setFile] = useState(null)
  const [inputKey, setInputKey] = useState(0)
  const [progress, setProgress] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const current = info.data
  const hasPdf = Boolean(current?.hasPdf)

  function chooseFile(event) {
    const chosen = event.target.files?.[0] ?? null
    setError('')
    if (!chosen) return setFile(null)
    if (!chosen.name.toLowerCase().endsWith('.pdf')) {
      setFile(null)
      return setError('Choose a .pdf file.')
    }
    if (chosen.size > MAX_MB * 1024 * 1024) {
      setFile(null)
      return setError(`The PDF is larger than ${MAX_MB} MB.`)
    }
    setFile(chosen)
  }

  async function run(action, success) {
    setBusy(true)
    setError('')
    try {
      await action()
      toast.success(success)
      setFile(null)
      setInputKey((key) => key + 1)
      info.reload()
    } catch (e) {
      setError(getApiErrorMessage(e, 'The request could not be completed.'))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  function upload() {
    if (!file) return
    if (hasPdf && !window.confirm('Replace the current PDF with this file? Readers keep their saved place, but page numbers may change.')) return
    run(() => uploadBookPdf(book.bookId, file, { replace: hasPdf, onProgress: setProgress }), hasPdf ? 'The PDF was replaced.' : 'The PDF was uploaded.')
  }

  function toggleEnabled() {
    run(() => setBookPdfEnabled(book.bookId, !current.isEnabled), current.isEnabled ? 'The PDF is hidden from readers.' : 'The PDF is available to readers again.')
  }

  function remove() {
    if (!window.confirm(`Remove the PDF of "${book.title}"? Readers will no longer be able to read it.`)) return
    run(() => deleteBookPdf(book.bookId), 'The PDF was removed.')
  }

  return (
    <Modal title="Reading copy (PDF)" onClose={onClose} busy={busy} dirty={Boolean(file) && !busy}>
      <div className="pdf-panel">
        <p className="pdf-book">
          <strong>{book.title}</strong>
          <span>{book.authorName}</span>
        </p>

        <ResourceView resource={info} isEmpty={false}>
          {hasPdf ? (
            <dl className="pdf-details">
              <div><dt>Status</dt><dd>{current.isEnabled ? 'Available to readers' : 'Hidden from readers'}</dd></div>
              <div><dt>Pages</dt><dd>{current.pageCount}</dd></div>
              <div><dt>Size</dt><dd>{formatSize(current.sizeBytes)}</dd></div>
              <div><dt>Version</dt><dd>{current.version}</dd></div>
              <div><dt>File</dt><dd>{current.originalFileName}</dd></div>
            </dl>
          ) : (
            <p className="pdf-none">This book has no PDF yet. Upload the complete book to let members read it in the app.</p>
          )}

          <label className="pdf-pick">
            <span>{hasPdf ? 'Replace with a new PDF' : 'Choose the PDF'}</span>
            <input key={inputKey} type="file" accept="application/pdf,.pdf" onChange={chooseFile} disabled={busy} />
          </label>
          <p className="pdf-hint">PDF files up to {MAX_MB} MB. Only upload books the library is allowed to distribute.</p>

          {progress !== null && (
            <div className="pdf-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress}%` }} />
            </div>
          )}

          <FormError message={error} focusOnShow={false} />

          <div className="modal-actions">
            <button className="primary-button" type="button" onClick={upload} disabled={!file || busy}>
              {busy && progress !== null ? `Uploading ${progress}%…` : hasPdf ? 'Replace PDF' : 'Upload PDF'}
            </button>
            {hasPdf && (
              <button className="secondary-button" type="button" onClick={toggleEnabled} disabled={busy}>
                {current.isEnabled ? 'Hide from readers' : 'Make available'}
              </button>
            )}
            {hasPdf && canRemove && (
              <button className="secondary-button" type="button" onClick={remove} disabled={busy}>
                Remove PDF
              </button>
            )}
          </div>
        </ResourceView>
      </div>
    </Modal>
  )
}
