# Architecture

DevNook is a zero-backend static web application built with **TypeScript**, **Vite**, and **vanilla DOM/SVG** (no UI framework, no HTML-injection sinks). Every tool is lazy-loaded so the initial visit only ships the shell and locally bundled fonts.

## Project Layout

```text
src/
  app/
    categories.ts     8 categories, icons, and metadata
    registry.ts       Discriminated union of text (147) and file (12) tools
    routes.ts         Hash route parser (#/tool-id, #/all-tools, etc.)
    search.ts         Search ranking and priority order
    sessions.ts       In-memory LRU mounted-session cache (6 total / 3 file)
    store.ts          Sole localStorage boundary (devnook.* preferences only)
    toolLoader.ts     Deduped lazy module loader + idle prefetch scheduler
  components/
    appShell.ts       Desktop sidebar, topbar, theme/density controls, mobile nav
    codeEditor.ts     Lazy-loaded CodeMirror 6 wrapper (highlighting, folding, search)
    editorLanguage.ts Pure syntax language inference per tool/pane
    lineNumbers.ts    Scroll-synced, CSS-contained line-number gutter
    searchOverlay.ts  ⌘K instant search overlay with keyboard navigation
    shell.ts          Shared text-tool workbench (options, split, tabs, Send to…)
    splitter.ts       Accessible desktop split separator & mobile pane tablist
    toolCard.ts       Tool & category cards with hover/focus prefetch hooks
  files/
    archive.ts        First-party central-directory ZIP validator + lazy fflate
    checksum.ts       WebCrypto SHA-256/384/512 streaming/digest helpers
    dataUri.ts        Chunked base64 data URI encoding
    downloads.ts      Tracked object-URL manager and download helpers
    dropzone.ts       Accessible drag/drop/picker with paste support
    exif.ts           Normalized metadata formatter + lazy exifr wrapper
    fileUi.ts         Shared file-tool frame, badges, and sortable table
    guards.ts         Central byte, pixel, entry, and ratio limits
    har.ts            HAR v1.2 parser & summarizer (strips response bodies)
    ico.ts            First-party ICO container writer
    image/            Worker-backed resize/convert/compress pipeline
    imageBatch.ts     Shared batch image workbench
    inspect.ts        Magic-byte, extension, text, and JSON classifier
    jsonTask.ts       Lazy JSON module worker (HAR & source maps)
    layout.ts         Two-pane split/tab layout for file tools
    paths.ts          Filename and ZIP-path sanitisation & deduplication
    sourceMap.ts      Source Map v3 parser & sanitized recovery helper
    svg.ts            SVG sanitiser & rasteriser
    tools/            12 FileToolModule implementations
  tools/              147 ToolModule implementations (+ co-located unit tests)
    regexTask.ts      Dedicated Web Worker runner with timeout guard
  main.ts             Bootstrapping, routing, session orchestration, pipe buffer
  styles.css          Design tokens, light/dark themes, responsive layout
public/
  icon.svg            Brand icon
  icon-192.png        PWA icon (192×192)
  icon-512.png        PWA icon (512×512, maskable)
  manifest.webmanifest
  sw.js               Same-origin static asset service worker
```

## Tool Contracts

`src/app/registry.ts` uses a discriminated union (`kind: 'text' | 'file'`):

- **`TextRegistryEntry`** loads a `ToolModule` (`src/tools/types.ts`) with declarative `options`, `sample` (plus optional `secondarySample` for diff/compare layouts), and a pure or async `transform(input, options, secondary?)` function.
- **`FileRegistryEntry`** loads a `FileToolModule` (`src/files/types.ts`) exposing `mount(container, context)` and returning a `{ destroy() }` handle that revokes object URLs and terminates workers.

## Workbench & Performance

### Retained LRU Sessions & Prefetch
- `src/app/sessions.ts` keeps up to **6 mounted tool sessions** in memory (**max 3 file sessions**), preserving inputs, options, outputs, and file queues across navigation without persisting user content.
- `src/app/toolLoader.ts` deduplicates concurrent imports, prefetches on card/sidebar hover or search highlight, and warms top favorites/recents during idle time.
- A 120 ms delay prevents loading-text flashes on fast or prefetched switches.

### Bundled vs. Lazy-Loaded Dependencies
- **Eagerly bundled:** `@fontsource-variable/fraunces` and `@fontsource-variable/inter` (local `.woff2` files, zero font CDNs).
- **Lazy-loaded in separate chunks:**
  - All 159 tool modules
  - `@codemirror/*` (`codeEditor-*.js` + per-language grammars, loaded only when a user toggles syntax highlighting)
  - `fflate` (ZIP create/extract)
  - `exifr` (EXIF/GPS parsing)
  - Module workers (`regexTask.worker.ts`, `jsonTask.worker.ts`, `files/image/worker.ts`)

### Tool Chaining (`Send to…`)
Text tool outputs can be piped straight into any other text tool via an in-memory `pendingPipe` slot in `src/main.ts`. The destination tool receives the text via `ToolShellHandle.setInput(text)` whether freshly mounted or reused from the LRU cache — nothing touches the URL or `localStorage`.

### Split Pane & Mobile Tabs
- Desktop (`≥ 1024px`): draggable `role="separator"` (`30–70%`, double-click resets to `50%`, Arrow/Home/End keys supported), persisted under `devnook.split`.
- Mobile (`< 1024px`): accessible `role="tablist"` switching between `Input`, optional `Second input`, and `Output` while preserving state in the DOM.

## Offline Support

`public/sw.js` (`devnook-v3`) registers only in production builds (`import.meta.env.PROD`):

- **Install precache:** core shell files (`./`, `index.html`, manifest, icons), hashed JS/CSS referenced by `index.html`, and the `.woff2`/`.ttf` font files referenced by that CSS.
- **Runtime caching:** navigation requests are network-first with cached `index.html` fallback; other same-origin GETs (including lazy tool chunks, `fflate`, `exifr`, and CodeMirror chunks) are cache-first and cached on first load.
- **Cache invalidation:** bump `CACHE_NAME` in `public/sw.js` when modifying shell assets so stale caches are purged on activation.

## Adding a New Tool

1. Add `src/tools/<id>.ts` (or `src/files/tools/<id>.ts`) and co-located `<id>.test.ts`.
2. Register it in `src/app/registry.ts` with `id`, `name`, `category`, `description`, `keywords`, and lazy `load: () => import(...)`.
3. Update registry/category/search tests if asserting exact counts.
4. Run `npm test && npm run build`.
