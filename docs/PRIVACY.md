# Privacy & Security Model

DevNook is built so you never have to *take our word for it* that your data stays local. There is no backend, no database, no analytics SDK, and no external asset CDN.

## Core Guarantees

- **Zero uploads.** Every transform, digest, parse, compression, and inspection runs strictly in browser memory (plus WebCrypto and local Web Workers).
- **Zero accounts or tracking.** No telemetry, error-reporting beacons, cookies, or third-party requests.
- **Zero user content in the URL.** Hash routes contain only tool IDs (`#/json-formatter`). Piped outputs via **Send to…** live purely in memory.
- **Zero user content in storage.** Only display preferences and tool IDs are stored in `localStorage`. Everything else disappears when you close the tab.
- **Local object URLs only.** File tools create in-memory `blob:` URLs for previews/downloads and revoke them on replacement, clear, session eviction, and destroy.
- **Safe offline cache.** The service worker handles same-origin `GET` requests for static assets only. User input never enters a request URL or body, so it cannot enter the cache.

## `localStorage` Keys

All writes live exclusively inside [`src/app/store.ts`](../src/app/store.ts):

| Key | Value | Purpose |
| --- | --- | --- |
| `devnook.favorites` | `string[]` | Starred tool IDs |
| `devnook.recents` | `string[]` | Up to 10 recently opened tool IDs |
| `devnook.theme` | `'system' \| 'light' \| 'dark'` | Color scheme preference |
| `devnook.density` | `'comfortable' \| 'compact'` | Spacing density preference |
| `devnook.split` | `30`–`70` (integer) | Global desktop split-pane ratio |
| `devnook.highlight` | `'true' \| 'false'` | Optional CodeMirror 6 syntax highlighting toggle |

## Auditable Checks

Run these from the repository root (CI runs the same invariants on every pull request):

```bash
# 1. No network calls in tools, components, app, or file modules
grep -rn "fetch(" src/tools src/components src/app src/files

# 2. localStorage is touched only by src/app/store.ts
grep -rn "localStorage" src

# 3. Tools never write to the URL hash
grep -rn "location.hash\s*=" src/tools src/files

# 4. No unsafe DOM/JS injection sinks
grep -rnE "innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function" src
```

Notes on expected matches:
- `src/tools/http-code-generator.ts` and `src/tools/curl-converter.ts` emit `fetch(...)` as *generated code strings* (never executed).
- `src/app/toolLoader.ts` defines a `prefetch()` method name for lazy module imports.
- `public/sw.js` uses `fetch` / `caches` strictly for same-origin static `GET` requests.

## Security Notes & Resource Limits

| Area | Safeguard / Limit |
| --- | --- |
| **JWT Inspector** | Decodes tokens without treating them as trusted (always shows a warning). Supports local WebCrypto verification for **HS256/384/512** (shared secret) and **RS256/384/512**, **PS256/384/512**, **ES256/384/512** (SPKI `PUBLIC KEY` PEM or JWK public key). Secrets and keys are never persisted. |
| **Hash / HMAC** | Intended for checksums and keyed digests, not password storage. |
| **Regex Tester** | Executes inside a dedicated Web Worker with a configurable timeout (default `1500 ms`, range `100–10,000 ms`) so catastrophic backtracking is terminated without freezing the tab. |
| **Text inputs & uploads** | 1,000,000-character cap; text uploads must be strict UTF-8 and are rejected above 2 MB before reading. |
| **Diff Checker** | Linear-space Myers diff up to **50,000 lines per side** with an 8,000-edit guard on the trimmed middle. |
| **Images** | 50 MB per file, 50 MP decoded max, 20 files / 100 MB per batch. |
| **SVG → PNG** | Sanitises active elements, scripts, event attributes, unsafe styles, and external references before rasterising; never renders untrusted SVG inline. |
| **HAR Analyzer** | 100 MB / 10,000 entries max; strips `content.text` response bodies from the parsed model; displays URLs as plain text (never clickable links); warns that HARs often contain auth tokens/cookies. |
| **Source Map Explorer** | 100 MB / 2,000 sources max; renders recovered code as literal text only; sanitises ZIP export paths. |
| **Checksum & File Inspector** | 100 MB max per file; reads only bytes needed locally. |
| **ZIP Toolkit** | Create: up to 100 entries / 200 MB. Open: first-party central-directory validation before extraction, rejecting encrypted entries, unsupported methods, duplicate names, ZIP64/multi-disk archives, > 200 MB archive, > 1,000 entries, > 100 MB per entry, > 500 MB declared uncompressed, and > 100× compression ratios. |

## Reporting Vulnerabilities

See [`SECURITY.md`](../SECURITY.md) for responsible disclosure instructions.
