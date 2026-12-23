# Changelog

All notable changes to DevNook are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-23

### Added
- **159 local, offline-ready developer utilities** across 8 categories: Format & convert (32), Encode & inspect (22), Test & compare (9), Generate (15), Calculators (30), Text (16), Design (23), and Files & assets (12).
- **12 developer-focused local file tools:** Image Compressor, Image Converter, Image Resizer, Image Metadata (EXIF/GPS inspect & strip), Favicon & App Icons, SVG → PNG (sanitised), Image → Data URI, Checksum Verifier, File Inspector, ZIP Toolkit, HAR Analyzer, and Source Map Explorer.
- **Workbench UX:** resizable desktop split pane (`30–70%`, persisted), accessible mobile pane tabs, retained LRU sessions (6 total / 3 file), hover/search intent prefetch, `⌘K` search overlay, light/dark themes, and comfortable/compact density.
- **Power-user editing:** scroll-synced line-number gutters on every text pane, optional lazy-loaded CodeMirror 6 syntax highlighting/folding/search (`⌘F`) for 8 languages, and in-memory **Send to…** tool chaining.
- **Security & scale upgrades:** dedicated Web Worker with timeout guard for Regex Tester, linear-space Myers diff up to 50,000 lines per side, local WebCrypto verification for HS/RS/PS/ES JWTs (PEM SPKI & JWK public keys), and strict size/pixel/entry/ratio guards across file tools.
- **Offline PWA:** same-origin-only service worker (`devnook-v3`) with locally bundled Fraunces & Inter fonts and lazy-loaded tool chunks.
- **Automated quality & CI:** 173 unit test files (1,571 tests), strict TypeScript build, GitHub Actions CI with privacy-invariant checks, GitHub Pages deployment workflow, and Dependabot.
