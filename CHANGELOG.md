# Changelog

All notable changes to DevNook are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.2.0] - 2026-12-25

### Added
- **JSON Auto-Repair + Interactive Tree Preview:** `json-formatter` can repair malformed JSON (comments, single quotes, unquoted keys, trailing commas, Python/JS literals, unclosed brackets) and render a collapsible Tree view with 1-click JSONPath (`$.a.b[0]`) and JS (`data.a.b[0]`) copy chips.
- **JS / TS Formatter & Minifier (`#/js-formatter`):** Lazy-loaded Prettier formatting for JavaScript/JSX and TypeScript/TSX, plus local minification with optional comment and `console.*` stripping.
- **CSS & XPath Selector Tester (`#/selector-tester`):** Test CSS selectors and XPath queries against HTML/XML locally with matched HTML/XML, text, or attribute extraction.
- **KeyboardEvent & Shortcut Inspector (`#/keyboard-inspector`):** Live capture pad showing `key`, `code`, `location`, modifiers, OS/browser shortcut conflict hints, and copyable TypeScript `keydown` guard snippets.
- **Offline PWA:** Bumped service worker cache to `devnook-v7` (165 tools total).

## [1.1.0] - 2026-12-25

### Added
- **Saved Pipelines (`#/pipelines`):** Build, save (up to 20 recipes under `devnook.pipelines`, tool IDs and options only), import/export JSON, and run multi-step local tool chains with collapsible per-step trace and error-halting; save any active **Send to…** chain directly via **Save as pipeline…**.
- **Sandboxed Live Output Preview:** Toggle live preview in the output pane for HTML, Markdown, and SVG tools (`<iframe sandbox="">` with no scripts/same-origin for HTML & Markdown; sanitised `blob:` `<img>` for SVG).
- **3 new local developer tools (162 total):**
  - **X.509 / SSL Cert Inspector** (`#/x509-inspector`): ASN.1/DER/PEM certificate and CSR parser with SANs, validity, and WebCrypto SHA-256 fingerprint.
  - **JSON → Zod / Go / Rust / Pydantic** (`#/json-to-code`): Multi-target schema/struct generator.
  - **CSS Grid & Flexbox Playground** (`#/css-layout-generator`): Interactive layout generator with previewable HTML/CSS.
- **Offline PWA:** Bumped service worker cache to `devnook-v6`.

## [1.0.0] - 2026-12-23

### Added
- **159 local, offline-ready developer utilities** across 8 categories: Format & convert (32), Encode & inspect (22), Test & compare (9), Generate (15), Calculators (30), Text (16), Design (23), and Files & assets (12).
- **12 developer-focused local file tools:** Image Compressor, Image Converter, Image Resizer, Image Metadata (EXIF/GPS inspect & strip), Favicon & App Icons, SVG → PNG (sanitised), Image → Data URI, Checksum Verifier, File Inspector, ZIP Toolkit, HAR Analyzer, and Source Map Explorer.
- **Workbench UX:** resizable desktop split pane (`30–70%`, persisted), accessible mobile pane tabs, retained LRU sessions (6 total / 3 file), hover/search intent prefetch, `⌘K` search overlay, light/dark themes, and comfortable/compact density.
- **Power-user editing:** scroll-synced line-number gutters on every text pane, optional lazy-loaded CodeMirror 6 syntax highlighting/folding/search (`⌘F`) for 8 languages, and in-memory **Send to…** tool chaining.
- **Security & scale upgrades:** dedicated Web Worker with timeout guard for Regex Tester, linear-space Myers diff up to 50,000 lines per side, local WebCrypto verification for HS/RS/PS/ES JWTs (PEM SPKI & JWK public keys), and strict size/pixel/entry/ratio guards across file tools.
- **Offline PWA:** same-origin-only service worker (`devnook-v3`) with locally bundled Fraunces & Inter fonts and lazy-loaded tool chunks.
- **Automated quality & CI:** 173 unit test files (1,571 tests), strict TypeScript build, GitHub Actions CI with privacy-invariant checks, GitHub Pages deployment workflow, and Dependabot.
