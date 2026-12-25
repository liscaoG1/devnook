# Reddit Launch Posts

Ready-to-paste launch posts tailored for each subreddit's audience and rules. Attach 1–2 screenshots from [`docs/assets/`](./assets/) (`home-light.png` / `home-dark.png`) where the subreddit allows image/gallery posts.

---

## 1. `r/webdev` (Post on **Showoff Saturday**)

**Title:**
> I built DevNook — 165 offline-first developer tools in one browser tab (zero uploads, zero tracking, MIT)

**Body:**
> I got tired of pasting JWTs, HAR captures, private keys, and SQL queries into random ad-filled websites, so I built **DevNook**: a single static web app with **165 developer utilities** that run 100% locally in your browser.
>
> - **Live Demo:** https://liscaoG1.github.io/devnook/
> - **GitHub (MIT):** https://github.com/liscaoG1/devnook
>
> **What’s inside:**
> - **Workbench UX:** Scroll-synced line numbers, lazy-loaded CodeMirror 6 highlighting (`⌘F` + code folding for 8 languages), resizable split panes, and instant `⌘K` search.
> - **Saved Pipelines (`#/pipelines`):** Chain tools together in memory (e.g. Base64 → JSON Repair → JSON → Zod) and save reusable recipes locally (only tool IDs and options are stored — never your input data) with JSON import/export.
> - **Sandboxed Live Preview:** Toggle live previews for HTML, Markdown, SVG (sanitised), and an interactive **JSON Tree** with 1-click JSONPath (`$.a.b[0]`) and JS accessor copy.
> - **Developer-focused tooling:**
>   - JSON Formatter with auto-repair (trailing commas, comments, single quotes, Python literals)
>   - JS / TS Formatter & Minifier (lazy-loaded Prettier + comment/`console.*` stripper)
>   - X.509 / SSL Cert & CSR Inspector (pure TS ASN.1/DER/PEM + WebCrypto SHA-256)
>   - JWT Inspector (local HS/RS/PS/ES verification via WebCrypto)
>   - Worker-isolated Regex Tester + 50k-line Myers Diff
>   - CSS & XPath Selector Tester + interactive KeyboardEvent & Shortcut Inspector
>   - Local file tools: HAR Analyzer, Source Map Explorer, ZIP Toolkit, SVG → PNG, Image EXIF/GPS stripper
>
> **Stack & Privacy:** TypeScript + Vite, zero backend, zero analytics, zero cookies, locally bundled fonts, and a same-origin-only service worker so it works offline as a PWA.
>
> Would love feedback on what tools or workbench shortcuts you’d want next!

---

## 2. `r/selfhosted`

**Title:**
> DevNook: 165 client-side developer utilities in a single static PWA (zero backend, zero telemetry, MIT)

**Body:**
> If you want an offline-capable, self-hostable Swiss Army knife for everyday dev tasks (JSON/YAML/TOML/SQL formatting, JWT & X.509 cert inspection, HAR & Source Map analysis, Regex testing, Diffing, Chmod/CIDR calculators, etc.) without any server or telemetry:
>
> - **Live static build:** https://liscaoG1.github.io/devnook/
> - **Source (MIT):** https://github.com/liscaoG1/devnook
>
> **Why it’s easy to self-host and audit:**
> - Pure static `dist/` output — serve it from Nginx, Caddy, S3, or GitHub Pages, or install it as an offline PWA.
> - Zero external network requests, zero analytics, and `localStorage` only stores theme/favorites/pipeline recipes (never user payloads).
> - Automated CI privacy checks verify that `localStorage` is isolated to `src/app/store.ts`, no unsafe DOM/eval sinks exist, and tools never write user data into URLs.

---

## 3. `r/opensource`

**Title:**
> [Showoff] DevNook — MIT-licensed, offline-first workbench of 165 local developer tools

**Body:**
> I open-sourced **DevNook**, a privacy-first browser workbench with **165 developer tools** (formatters, encoders, X.509/JWT inspectors, regex/diff/selector testers, HAR/Source Map/ZIP analyzers, and saved multi-step pipelines).
>
> - **Repo (MIT):** https://github.com/liscaoG1/devnook
> - **Live App:** https://liscaoG1.github.io/devnook/
>
> **Engineering highlights:**
> - Every tool is lazy-loaded as its own chunk (`npm run build` outputs per-tool static SEO pages + `sitemap.xml` alongside the PWA).
> - 182 unit test files (1,666 tests) covering transforms, privacy invariants, registry conformance, and guards.
> - Built with vanilla TypeScript + Vite — no bloated runtime framework, locally bundled fonts, and strict CI privacy checks.
>
> Contributions, bug reports, and new client-side developer tool ideas are very welcome!

---

## 4. `r/typescript`

**Title:**
> Built a 165-tool TypeScript developer workbench (ASN.1 X.509 parser, JSON → Zod/Go/Rust/Pydantic, Worker Regex, lazy Prettier & CodeMirror)

**Body:**
> I built **DevNook** in strict TypeScript + Vite — a zero-backend, offline-first workbench with 165 browser-local developer tools:
>
> - **Repo:** https://github.com/liscaoG1/devnook
> - **Live:** https://liscaoG1.github.io/devnook/
>
> **TypeScript-heavy pieces you might find interesting:**
> - **Pure TS ASN.1/DER/PEM parser** (`x509-inspector`) + WebCrypto SHA-256 fingerprinting for SSL certs & CSRs.
> - **JSON type inference & codegen** (`json-to-code`) emitting Zod schemas, Go structs, Rust Serde structs, and Python Pydantic v2 models.
> - **JSON Auto-Repair + interactive Tree** (`json-formatter`) with 1-click JSONPath (`$.a.b[0]`) and TS/JS accessor copy.
> - **Lazy-loaded Prettier (`#/js-formatter`) & CodeMirror 6**, keeping the initial entry bundle at ~35 KB gzipped while all 165 tools load on demand.
> - **182 test files (1,666 Vitest tests)** + strict `tsc --noEmit`.
