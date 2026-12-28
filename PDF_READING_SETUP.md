# Complete PDF books: upload, reading, progress and quotes

Each existing book can have **one complete PDF**. Members read it in the mobile app; their place in the book and
their saved quotations are stored per user in the same database. Only upload books the library is allowed to
distribute.

## Uploading a PDF (admin / librarian)

**Web app → Manage books → the `PDF` button on a book's row.** Choose the file and press *Upload PDF*.
The same dialog can *Replace* the file, *Hide from readers* (keeps the file but nobody can open it) and, for
admins, *Remove PDF*. Replacing asks for confirmation; the old file is deleted only after the new one is saved.

Rules the server enforces: `.pdf` extension, a real PDF (it must start with `%PDF-` and open as a PDF, not
password-protected), at most `BookFiles:MaxSizeMegabytes` (default 100 MB), and the book must already exist.
The PDF is attached to the book's existing `BookId`, so no duplicate book is created.

Without the web screen (for example from PowerShell), using the book's id from the catalog:

```powershell
curl.exe -X POST "http://localhost:5154/api/books/8/pdf" `
  -H "Authorization: Bearer <admin-or-librarian-token>" `
  -F "file=@C:\books\girl-in-room-105.pdf;type=application/pdf"
```

`POST` uploads the first PDF (409 if one exists), `PUT` replaces it (404 if there is none).

## Where the files live

The database only stores a reference (a generated file name) plus the page count, size and a checksum in the
`BookFiles` table. The bytes are written to a folder that is **not** served as static content:

```json
"BookFiles": {
  "RootPath": "D:/library-data/book-files",
  "MaxSizeMegabytes": 100,
  "RequireActiveLoan": false
}
```

- `RootPath` defaults to `App_Data/book-files` next to the API. **On Render (or any host with a temporary disk) attach
  a persistent disk and point `RootPath` at it** (environment variable `BookFiles__RootPath`), otherwise uploads are
  lost on every deploy. Storage sits behind `IBookFileStorage`, so object storage (S3, Azure Blob) can replace the
  local folder later without touching the rest.
- `RequireActiveLoan: true` limits members to books they currently have borrowed. The default lets any signed-in user
  read a book that has a PDF.

## Reading access

The PDF is only reachable through `GET /api/books/{id}/pdf`, which needs a valid login token (Range requests are
supported). There is no public file link. A disabled PDF answers 404 to readers and stays available to staff.

## API summary

| Endpoint | Who | Purpose |
|---|---|---|
| `POST/PUT /api/books/{id}/pdf` | Admin, Librarian | Upload / replace (multipart field `file`) |
| `PATCH /api/books/{id}/pdf` `{isEnabled}` | Admin, Librarian | Hide or show the PDF |
| `DELETE /api/books/{id}/pdf` | Admin | Remove the PDF and its file |
| `GET /api/books/{id}/pdf/info` | Any signed-in user | Has a PDF? pages, size, version |
| `GET /api/books/{id}/pdf` | Any signed-in user | The PDF |
| `GET /api/reading-progress`, `GET/PUT/DELETE …/{bookId}` | The user, own data only | Page, completed flag, last read |
| `GET/POST /api/quotes`, `PUT/DELETE /api/quotes/{id}` | The user, own data only | Saved quotations and notes |

Reading progress is `current page / total pages`; the server uses the PDF's real page count, so a replaced file with a
different length is handled. Quotes are limited to 600 characters (a passage, not a way to copy a book out) and notes to
1000.

## Database

PostgreSQL: the EF migration `AddReadingFeatures` (new tables `BookFiles`, `ReadingProgress`, `Quotes`; nothing existing
is changed) is applied on startup like the other migrations. Local SQLite gets the same tables automatically.

## The mobile reader

PDFs are shown with PDF.js inside a WebView, which works in Expo Go (no custom native build). Limits to know about:
no continuous vertical scroll (pages turn horizontally, with zoom), very large PDFs on older phones can be slow, and
scanned PDFs without a text layer can be read but their text cannot be selected for quotes (a quote can still be typed
or pasted). Regenerate the bundled viewer with `npm run build:pdf-viewer` in `LibraryManagement.Mobile` after changing
`src/pdf/viewer.template.html` or the `pdfjs-dist` version.
