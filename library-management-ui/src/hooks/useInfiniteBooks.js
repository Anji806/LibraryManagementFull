import { useCallback, useEffect, useRef, useState } from 'react'
import { getApiErrorMessage } from '../services/api.js'
import { getBooksPage } from '../services/bookService.js'

const PAGE_SIZE = 10

function initialState(search) {
  return {
    search, items: [], page: 0, hasMore: true,
    loaded: false, loadingMore: false, error: '', moreError: '',
  }
}

// Appends books that are not already listed (a book added meanwhile can shift a page boundary).
function mergeUnique(current, incoming) {
  const seen = new Set(current.map((book) => book.bookId))
  return [...current, ...incoming.filter((book) => !seen.has(book.bookId))]
}

// Loads the catalog page by page for infinite scrolling; the server does the searching.
// A new `search` starts again from page 1. The previous results stay on screen (`searching`)
// until the new first page arrives, so typing doesn't blank the table.
export function useInfiniteBooks(search) {
  const [stored, setStored] = useState(() => initialState(search))
  const searching = stored.loaded && stored.search !== search
  const state = searching
    ? { ...stored, hasMore: false, loadingMore: false, error: '', moreError: '' }
    : stored

  // Bumped whenever the search changes or the list is refreshed, so late responses are ignored.
  const generation = useRef(0)
  const busy = useRef(false)
  const latest = useRef(state)
  useEffect(() => { latest.current = state })

  const loadPage = useCallback(async (page, gen) => {
    busy.current = true
    try {
      const result = await getBooksPage({ page, pageSize: PAGE_SIZE, search })
      if (gen !== generation.current) return
      setStored((current) => ({
        ...current,
        search,
        items: page === 1 ? mergeUnique([], result.items) : mergeUnique(current.items, result.items),
        page,
        hasMore: result.hasMore,
        loaded: true,
        loadingMore: false,
        error: '',
        moreError: '',
      }))
    } catch (error) {
      if (gen !== generation.current) return
      const message = getApiErrorMessage(error, 'Could not load books.')
      setStored((current) => (page === 1
        ? { ...initialState(search), loaded: true, error: message }
        : { ...current, loadingMore: false, moreError: message }))
    } finally {
      if (gen === generation.current) busy.current = false
    }
  }, [search])

  // First page whenever the search changes.
  useEffect(() => {
    generation.current += 1
    const gen = generation.current
    busy.current = false
    // Deferred a tick so a StrictMode remount (or a fast search change) never sends a request nobody wants.
    queueMicrotask(() => { if (gen === generation.current) loadPage(1, gen) })
    return () => { generation.current += 1 }
  }, [loadPage])

  const loadMore = useCallback(() => {
    const { hasMore, loaded, page } = latest.current
    if (busy.current || !loaded || !hasMore) return
    setStored((current) => ({ ...current, loadingMore: true, moreError: '' }))
    loadPage(page + 1, generation.current)
  }, [loadPage])

  // Re-reads everything loaded so far in place (for example after a book is borrowed),
  // without sending the user back to the top.
  const refresh = useCallback(async () => {
    const pages = Math.max(latest.current.page, 1)
    generation.current += 1
    const gen = generation.current
    busy.current = true
    try {
      const results = await Promise.all(
        Array.from({ length: pages }, (_, i) => getBooksPage({ page: i + 1, pageSize: PAGE_SIZE, search })),
      )
      if (gen !== generation.current) return
      setStored((current) => ({
        ...current,
        items: results.reduce((all, result) => mergeUnique(all, result.items), []),
        page: pages,
        hasMore: results[results.length - 1].hasMore,
        error: '',
        moreError: '',
      }))
    } catch {
      /* the visible list stays as it is */
    } finally {
      if (gen === generation.current) busy.current = false
    }
  }, [search])

  const retry = useCallback(() => {
    if (latest.current.items.length === 0) {
      generation.current += 1
      setStored(initialState(search))
      loadPage(1, generation.current)
    } else {
      loadMore()
    }
  }, [loadMore, loadPage, search])

  return { ...state, loading: !state.loaded, searching, loadMore, refresh, retry }
}
