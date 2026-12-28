export type ReaderTheme = 'light' | 'sepia' | 'dark';

export type TapZone = 'left' | 'center' | 'right';

export type PdfViewerHandle = {
  goTo: (page: number) => void;
  next: () => void;
  prev: () => void;
  zoomBy: (factor: number) => void;
  setZoom: (zoom: number) => void;
  setTheme: (theme: ReaderTheme) => void;
  clearSelection: () => void;
};

export type PdfViewerProps = {
  bookId: number;
  /** The downloaded PDF on the phone (a file:// URI). The browser preview downloads it itself. */
  fileUri?: string;
  startPage: number;
  theme: ReaderTheme;
  ref?: React.Ref<PdfViewerHandle>;
  onReady: (pages: number) => void;
  onPage: (page: number, pages: number) => void;
  onSelection: (text: string, page: number) => void;
  onTap: (zone: TapZone) => void;
  onZoom?: (zoom: number) => void;
  onError: (message: string) => void;
};

/** What the viewer page posts back (see src/pdf/viewer.template.html). */
export type ViewerMessage =
  | { type: 'boot' }
  | { type: 'ready'; pages: number }
  | { type: 'page'; page: number; pages: number }
  | { type: 'selection'; text: string; page: number }
  | { type: 'tap'; zone: TapZone }
  | { type: 'zoom'; zoom: number }
  | { type: 'loading'; loaded: number; total: number }
  | { type: 'error'; phase: string; message: string; name?: string };
