import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'
import { Modal } from '../ui/Modal.jsx'
import { FormError } from '../ui/PageParts.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiErrorMessage } from '../../services/api.js'
import { createQuote, saveReadingProgress } from '../../services/readingService.js'
import { readPending, writePending } from '../../utils/pendingReading.js'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const SAVE_DELAY_MS = 1500
const QUOTE_MAX = 600
const THEMES = ['light', 'sepia', 'dark']
const THEME_LABEL = { light: 'Light', sepia: 'Sepia', dark: 'Dark' }

function QuoteDialog({ bookId, initialText, page, pages, onClose, onSaved }) {
  const [text, setText] = useState(initialText.slice(0, QUOTE_MAX))
  const [pageText, setPageText] = useState(String(page))
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event) {
    event.preventDefault()
    const pageNumber = Number.parseInt(pageText, 10)
    if (!text.trim()) return setError('Select some text in the book, or type the passage you want to keep.')
    if (pageText.trim() && (!Number.isFinite(pageNumber) || pageNumber < 1 || pageNumber > pages)) {
      return setError(`Enter a page from 1 to ${pages}.`)
    }
    setBusy(true)
    setError('')
    try {
      await createQuote({ bookId, text: text.trim(), pageNumber: pageText.trim() ? pageNumber : undefined, note: note.trim() })
      onSaved()
    } catch (e) {
      setError(getApiErrorMessage(e, 'The quotation could not be saved.'))
      setBusy(false)
    }
  }

  return (
    <Modal title="Save a quote" onClose={onClose} busy={busy} dirty={Boolean(note.trim())}>
      <form className="form-grid" onSubmit={save}>
        <div className="field">
          <label htmlFor="quote-text">Quotation</label>
          <textarea
            id="quote-text"
            rows={5}
            value={text}
            maxLength={QUOTE_MAX}
            onChange={(event) => setText(event.target.value)}
            placeholder="Select text on the page, or type or paste a passage"
          />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'right' }}>{text.length}/{QUOTE_MAX}</span>
        </div>
        <div className="field">
          <label htmlFor="quote-page">Page (of {pages})</label>
          <input id="quote-page" inputMode="numeric" value={pageText} onChange={(event) => setPageText(event.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="field">
          <label htmlFor="quote-note">Your note (optional)</label>
          <textarea id="quote-note" rows={3} value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
        </div>
        <FormError message={error} focusOnShow={false} />
        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save quote'}</button>
        </div>
      </form>
    </Modal>
  )
}

// The PDF reader: one page at a time with the page's text on top (so it can be selected), page navigation,
// zoom, three reading themes, an automatically saved place and saved quotations.
export function PdfReader({ bookId, userId, data, startPage, initiallyCompleted }) {
  const toast = useToast()
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const textRef = useRef(null)
  const renderRef = useRef(null)

  const [doc, setDoc] = useState(null)
  const [openError, setOpenError] = useState('')
  const [page, setPage] = useState(startPage)
  const [pages, setPages] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(0)
  const [theme, setTheme] = useState(() => window.localStorage.getItem('reader.theme.v1') || 'light')
  const [pageInput, setPageInput] = useState(String(startPage))
  const [selection, setSelection] = useState('')
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [quoteSeed, setQuoteSeed] = useState('')
  const [popover, setPopover] = useState(null)
  const lastSelection = useRef({ text: '', at: 0 })
  const [completed, setCompleted] = useState(initiallyCompleted)
  const [saveState, setSaveState] = useState('idle') // idle | saving | saved | offline

  // ---- open the document ----
  useEffect(() => {
    let cancelled = false
    let loaded = null
    const task = pdfjsLib.getDocument({ data: new Uint8Array(data), isEvalSupported: false })
    task.promise
      .then((pdf) => {
        if (cancelled) return pdf.destroy()
        loaded = pdf
        setDoc(pdf)
        setPages(pdf.numPages)
        setPage((current) => Math.max(1, Math.min(pdf.numPages, current)))
        return undefined
      })
      .catch((error) => {
        if (!cancelled) setOpenError(error?.name === 'PasswordException' ? 'This PDF is password-protected.' : 'This PDF could not be opened.')
      })
    return () => {
      cancelled = true
      if (loaded) loaded.destroy()
      else task.destroy()
    }
  }, [data])

  // ---- keep the page's width in step with the window ----
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined
    const observer = new ResizeObserver(() => setWidth(stage.clientWidth))
    observer.observe(stage)
    setWidth(stage.clientWidth)
    return () => observer.disconnect()
  }, [])

  // ---- draw the current page ----
  useEffect(() => {
    if (!doc || !width) return undefined
    let cancelled = false

    doc.getPage(page).then((pdfPage) => {
      if (cancelled) return undefined
      const base = pdfPage.getViewport({ scale: 1 })
      const fit = Math.min(width - 32, 900) / base.width
      const viewport = pdfPage.getViewport({ scale: fit * zoom })
      const ratio = Math.min(window.devicePixelRatio || 1, 2.5)

      const canvas = canvasRef.current
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`

      if (renderRef.current) renderRef.current.cancel()
      const task = pdfPage.render({
        canvasContext: canvas.getContext('2d'),
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null,
      })
      renderRef.current = task

      return task.promise
        .then(() => pdfPage.getTextContent())
        .then((content) => {
          if (cancelled) return
          const layer = textRef.current
          layer.innerHTML = ''
          layer.style.width = `${viewport.width}px`
          layer.style.height = `${viewport.height}px`
          // PDF.js sizes and places each word from this value; without it the text layer is drawn at the wrong size
          // and position, so a selection does not line up with the words on the page.
          layer.style.setProperty('--scale-factor', String(viewport.scale))
          pdfjsLib.renderTextLayer({ textContentSource: content, container: layer, viewport, textDivs: [] })
        })
    }).catch(() => { /* a newer render replaced this one */ })

    return () => {
      cancelled = true
    }
  }, [doc, page, zoom, width])

  // ---- selected text, for "Save quote" ----
  useEffect(() => {
    function currentSelection() {
      const selected = window.getSelection()
      const layer = textRef.current
      if (!selected || !layer || selected.isCollapsed || !layer.contains(selected.anchorNode)) return null
      const text = selected.toString().replace(/\s+/g, ' ').trim()
      return text ? { text, rect: selected.getRangeAt(0).getBoundingClientRect() } : null
    }

    function onSelectionChange() {
      const found = currentSelection()
      setSelection(found?.text ?? '')
      if (found) lastSelection.current = { text: found.text, at: Date.now() }
      else setPopover(null)
    }

    // The floating button appears once the reader has finished selecting (mouse up / finger lifted).
    function onSelectionEnd() {
      setTimeout(() => {
        const found = currentSelection()
        if (found) setPopover({ x: found.rect.left + found.rect.width / 2, y: found.rect.bottom })
      }, 0)
    }

    document.addEventListener('selectionchange', onSelectionChange)
    document.addEventListener('mouseup', onSelectionEnd)
    document.addEventListener('touchend', onSelectionEnd)
    document.addEventListener('keyup', onSelectionEnd)
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange)
      document.removeEventListener('mouseup', onSelectionEnd)
      document.removeEventListener('touchend', onSelectionEnd)
      document.removeEventListener('keyup', onSelectionEnd)
    }
  }, [])

  // Opens the quote dialog with the selected text. If pressing a button cleared the selection a moment ago
  // (touch screens do this), the last selection is still used.
  function openQuote() {
    const recent = Date.now() - lastSelection.current.at < 15000 ? lastSelection.current.text : ''
    setQuoteSeed(selection || recent)
    setPopover(null)
    setQuoteOpen(true)
  }

  // ---- saving the reader's place ----
  const latest = useRef({ page: startPage, completed: initiallyCompleted })
  const timer = useRef(null)
  const sending = useRef(false)
  const flushRef = useRef(() => {})

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    if (sending.current) return
    const payload = { ...latest.current }
    sending.current = true
    setSaveState('saving')
    try {
      await saveReadingProgress(bookId, { currentPage: payload.page, isCompleted: payload.completed })
      if (latest.current.page === payload.page && latest.current.completed === payload.completed) writePending(userId, bookId, null)
      setSaveState('saved')
    } catch (error) {
      const status = error?.response?.status
      if (status && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
        writePending(userId, bookId, null) // the server will never accept it
        setSaveState('idle')
      } else {
        writePending(userId, bookId, { page: payload.page, isCompleted: payload.completed })
        setSaveState('offline')
        timer.current = setTimeout(() => flushRef.current(), 20000)
      }
    } finally {
      sending.current = false
    }
  }, [bookId, userId])

  useEffect(() => {
    flushRef.current = flush
  }, [flush])

  const record = useCallback((nextPage, nextCompleted) => {
    latest.current = { page: nextPage, completed: nextCompleted }
    writePending(userId, bookId, { page: nextPage, isCompleted: nextCompleted })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => flush(), SAVE_DELAY_MS)
  }, [bookId, userId, flush])

  // Anything left over from an earlier visit is sent now; the place is also sent when the tab is hidden or closed.
  useEffect(() => {
    // Deferred a tick: the effect does not set state synchronously.
    if (readPending(userId, bookId)) queueMicrotask(() => flush())
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [bookId, userId, flush])

  // ---- navigation ----
  const goTo = useCallback((target) => {
    if (!pages) return
    const next = Math.max(1, Math.min(pages, Math.round(target)))
    setPage(next)
    setPopover(null)
    setPageInput(String(next))
    record(next, latest.current.completed)
    stageRef.current?.scrollTo({ top: 0 })
  }, [pages, record])

  useEffect(() => {
    function onKey(event) {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown') goTo(page + 1)
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') goTo(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo, page])

  function changeTheme() {
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]
    setTheme(next)
    window.localStorage.setItem('reader.theme.v1', next)
  }

  function markCompleted(value) {
    setCompleted(value)
    record(page, value)
    flush()
    toast.success(value ? 'Marked as completed.' : 'Moved back to your reading list.')
  }

  if (openError) return <p className="form-error" role="alert">{openError}</p>

  const percent = completed ? 100 : pages ? Math.round((page / pages) * 100) : 0
  const remaining = completed ? 0 : Math.max(0, pages - page)

  return (
    <div className="reader" data-theme={theme}>
      <div className="reader-toolbar" role="toolbar" aria-label="Reader controls">
        <div className="reader-group">
          <button className="secondary-button small" type="button" onClick={() => goTo(page - 1)} disabled={page <= 1}>← Previous</button>
          <form
            className="reader-page-form"
            onSubmit={(event) => { event.preventDefault(); goTo(Number(pageInput)) }}
          >
            <label htmlFor="reader-page">Page</label>
            <input
              id="reader-page"
              inputMode="numeric"
              value={pageInput}
              onChange={(event) => setPageInput(event.target.value.replace(/\D/g, ''))}
              onBlur={() => setPageInput(String(page))}
            />
            <span>of {pages || '…'}</span>
          </form>
          <button className="secondary-button small" type="button" onClick={() => goTo(page + 1)} disabled={!pages || page >= pages}>Next →</button>
        </div>

        <div className="reader-group">
          <button className="secondary-button small" type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z / 1.25).toFixed(2)))} aria-label="Zoom out">−</button>
          <button className="secondary-button small" type="button" onClick={() => setZoom(1)} aria-label="Fit the page to the window">{Math.round(zoom * 100)}%</button>
          <button className="secondary-button small" type="button" onClick={() => setZoom((z) => Math.min(3, +(z * 1.25).toFixed(2)))} aria-label="Zoom in">+</button>
          <button className="secondary-button small" type="button" onClick={changeTheme} aria-label={`Reading theme: ${THEME_LABEL[theme]}. Click to change.`}>
            {THEME_LABEL[theme]}
          </button>
          <button
            className={selection ? 'primary-button small' : 'secondary-button small'}
            type="button"
            onClick={openQuote}
          >
            Save quote
          </button>
        </div>
      </div>

      {popover && (
        <button
          className="primary-button small reader-quote-pop"
          type="button"
          style={{ left: Math.max(70, Math.min(window.innerWidth - 70, popover.x)), top: popover.y + 8 }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={openQuote}
        >
          Save quote
        </button>
      )}

      <div className="reader-stage" ref={stageRef}>
        <div className="reader-page">
          <canvas ref={canvasRef} />
          <div className="reader-text" ref={textRef} />
        </div>
      </div>

      <div className="reader-footer">
        <div className="reader-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Reading progress">
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className="reader-footer-row">
          <span>{percent}% completed · {remaining} page{remaining === 1 ? '' : 's'} left</span>
          <span className={`reader-save reader-save-${saveState}`} role="status">
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : saveState === 'offline' ? 'Not saved yet · will retry' : ''}
          </span>
          {completed ? (
            <button className="secondary-button small" type="button" onClick={() => markCompleted(false)}>Mark as not completed</button>
          ) : (
            <button className="secondary-button small" type="button" onClick={() => markCompleted(true)}>Mark as completed</button>
          )}
        </div>
      </div>

      {quoteOpen && (
        <QuoteDialog
          bookId={bookId}
          initialText={quoteSeed}
          page={page}
          pages={pages || 1}
          onClose={() => setQuoteOpen(false)}
          onSaved={() => {
            setQuoteOpen(false)
            setSelection('')
            window.getSelection()?.removeAllRanges()
            toast.success('Quote saved. You can find it under My quotes.')
          }}
        />
      )}
    </div>
  )
}
