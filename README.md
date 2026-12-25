<div align="center">

<img src="./public/icon.svg" alt="DevNook logo" width="68" height="68" />

# DevNook

**165 fast, private developer tools that run 100% in your browser.**  
No accounts. No uploads. No analytics. Works offline as a PWA.

[![CI](https://github.com/liscaoG1/devnook/actions/workflows/ci.yml/badge.svg)](https://github.com/liscaoG1/devnook/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-26231e.svg?style=flat)](./LICENSE)
[![Tools](https://img.shields.io/badge/tools-165-1f5c32.svg?style=flat)](./docs/TOOLS.md)
[![Offline PWA](https://img.shields.io/badge/PWA-offline%20ready-36437d.svg?style=flat)](./docs/ARCHITECTURE.md#offline-support)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12-594e33.svg?style=flat)](./.nvmrc)

**[Live Demo](https://liscaoG1.github.io/devnook/)** · **[All 165 Tools](./docs/TOOLS.md)** · **[Privacy Model](./docs/PRIVACY.md)** · **[Architecture](./docs/ARCHITECTURE.md)** · **[Contributing](./CONTRIBUTING.md)**

</div>

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/home-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/home-light.png" />
    <img src="./docs/assets/home-light.png" alt="DevNook home screen with 165 developer tools across 8 categories" width="100%" />
  </picture>
</p>

## Why DevNook?

Stop pasting tokens, configs, HAR captures, or images into random ad-filled websites. DevNook is a single static web app designed to live in a pinned tab or offline PWA:

- **100% local & auditable** — Zero backend, zero uploads, zero telemetry, zero third-party requests. Verify the entire privacy boundary with 3 `grep` commands.
- **165 utilities across 8 categories** — Everyday text transforms alongside 12 developer-focused local file tools (HAR Analyzer, Source Map Explorer, ZIP Toolkit, SVG → PNG, Image Metadata, Checksum Verifier, and more).
- **Built like a real workbench** — Scroll-synced line numbers on every text pane, optional lazy-loaded CodeMirror 6 syntax highlighting (`JSON`, `HTML`, `CSS`, `XML`, `SQL`, `JS/TS`, `Markdown`, `YAML`) with folding & `⌘F`, sandboxed Live Output Preview for HTML/Markdown/SVG, resizable split panes, mobile tabs, and instant `⌘K` search.
- **In-memory tool chaining & Saved Pipelines** — Pipe any text tool's output straight into another with **Send to…**, or save reusable multi-step recipes under `#/pipelines` (tool IDs & options only, JSON import/export) without ever storing user payloads.
- **Safe on large or untrusted input** — Dedicated Web Worker for Regex Tester with timeout protection against catastrophic backtracking, linear-space Myers diff up to 50,000 lines, local HS/RS/PS/ES JWT verification via WebCrypto, SVG sanitisation, and strict image/ZIP/HAR guards.
- **Fast & offline-first** — Lazy-loaded tool chunks, retained LRU sessions, locally bundled Fraunces & Inter fonts, and a same-origin-only service worker.

## What's Inside

| Category | Tools | Highlights |
| --- | ---: | --- |
| **Format & convert** | 34 | JSON Formatter (Auto-Repair + Tree), Prettier JS/TS Formatter, YAML/TOML/SQL/HTML/CSS/XML, JSON → Zod/Go/Rust/Pydantic |
| **Encode & inspect** | 23 | JWT Inspector (HS/RS/PS/ES), X.509/SSL & CSR Inspector, Hash & HMAC, Base64, TOTP |
| **Test & compare** | 11 | Worker-isolated Regex Tester, Myers Diff (50k lines), CSS & XPath Selector Tester, KeyboardEvent Inspector |
| **Generate** | 15 | cURL Converter, HTTP Code Generator, UUID/NanoID, Passwords, Mock Data, QR Codes |
| **Calculators** | 30 | Cron Explainer, IP/Subnet/CIDR/IPv6, Chmod, Number Base, Units, Timezones, Stats |
| **Text** | 16 | Markdown ⇄ HTML, TOC & Link Extractors, Line Tools, Text Redactor, Analyzer |
| **Design** | 24 | CSS Grid & Flexbox Playground, Contrast Checker, Gradients, SVG Optimizer, Barcodes |
| **Files & assets** | 12 | HAR Analyzer, Source Map Explorer, ZIP Toolkit, Image Batch Suite, Checksum, Favicons |

**[Browse the complete 165-tool index →](./docs/TOOLS.md)**

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="./docs/assets/workbench-split.png" alt="JSON Formatter workbench with CodeMirror syntax highlighting and split pane" />
      <p align="center"><sub>Split-pane workbench with line numbers & lazy CodeMirror 6</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/assets/file-tools.png" alt="Local HAR Analyzer inspecting HTTP requests in the browser" />
      <p align="center"><sub>Local HAR Analyzer — sensitive data stays on device</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/assets/command-palette.png" alt="Instant Cmd+K search overlay" />
      <p align="center"><sub>Instant ⌘K search with hover/keyboard prefetch</sub></p>
    </td>
    <td width="50%">
      <p align="center">
        <img src="./docs/assets/mobile.png" alt="Mobile layout with pane tabs" width="210" />
      </p>
      <p align="center"><sub>Responsive mobile workbench with accessible pane tabs</sub></p>
    </td>
  </tr>
</table>

## Quick Start

Requires **Node.js 22.12+**.

```bash
git clone https://github.com/liscaoG1/devnook.git
cd devnook
npm install
npm run dev
```

Build and preview the static production bundle (with offline service worker enabled):

```bash
npm run build        # tsc --noEmit && vite build -> dist/
npm run preview      # serve dist/ locally with service worker active
npm test             # run unit test suite (Vitest)
```

### Self-Hosting

`npm run build` outputs a fully static `dist/` folder that works on any host (GitHub Pages, Netlify, Cloudflare Pages, S3 + CloudFront, nginx, Caddy):

- Hash routing (`#/json-formatter`) requires **no server rewrite rules**.
- Hosting under a subpath? Build with `npm run build -- --base=/devnook/`.
- When changing shell assets, bump `CACHE_NAME` in [`public/sw.js`](./public/sw.js).

## Privacy You Can Verify

Nothing you type, paste, drop, or inspect leaves your browser tab. Only display preferences (`devnook.favorites`, `devnook.recents`, `devnook.theme`, `devnook.density`, `devnook.split`, `devnook.highlight`) are saved in `localStorage`.

<details>
<summary>Run the auditable privacy checks yourself</summary>

```bash
# 1. No network calls with user content in tools, components, app, or files
grep -rn "fetch(" src/tools src/components src/app src/files

# 2. localStorage is touched exclusively by the preferences store
grep -rn "localStorage" src

# 3. Tools never write user content to the URL hash
grep -rn "location.hash\s*=" src/tools src/files
```

Read the full boundary, `localStorage` key table, and security limits in **[`docs/PRIVACY.md`](./docs/PRIVACY.md)**.

</details>

## Documentation

| Doc | Contents |
| --- | --- |
| [`docs/TOOLS.md`](./docs/TOOLS.md) | Complete index of all 165 tools across 8 categories |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | App shell, lazy loading, workers, LRU sessions, service worker, adding tools |
| [`docs/PRIVACY.md`](./docs/PRIVACY.md) | Threat model, storage keys, auditable checks, input caps & guards |

## Contributing

Contributions, bug reports, and new client-side tool ideas are welcome! Check [`CONTRIBUTING.md`](./CONTRIBUTING.md) for local setup, PR checklists, and how to plug a new tool into `src/app/registry.ts`.

For security issues, please follow [`SECURITY.md`](./SECURITY.md) instead of opening a public issue.

## License

[MIT](./LICENSE) © 2026 DevNook Contributors
