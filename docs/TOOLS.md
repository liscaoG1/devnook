# Tool Catalogue (165 tools)

Every tool runs locally in your browser with zero uploads, accounts, or tracking. Text tools support line-number gutters, resizable split panes, mobile pane tabs, sandboxed live output previews for HTML/Markdown/SVG, and in-memory "Send to…" chaining (plus `#/pipelines` saved recipes); supported code tools also include lazy-loaded CodeMirror 6 syntax highlighting.

| Category | Count | Mode |
| --- | ---: | --- |
| [Format & convert](#format-convert) | 34 | Text workbench |
| [Encode & inspect](#encode-inspect) | 23 | Text workbench |
| [Test & compare](#test-compare) | 11 | Text + interactive workbench |
| [Generate](#generate) | 15 | Text workbench |
| [Calculators](#calculators) | 30 | Text workbench |
| [Text](#text) | 16 | Text workbench |
| [Design](#design) | 24 | Text workbench |
| [Files & assets](#files-assets) | 12 | Local file workbench |

## Format & convert (34)

| Tool | Route | Description |
| --- | --- | --- |
| **JSON Formatter** | `#/json-formatter` | Format, minify, and validate JSON; sort keys and control indentation. |
| **JSON Flatten ⇄ Unflatten** | `#/json-flatten` | Flatten nested JSON to dot-path keys or rebuild nested JSON. |
| **YAML ⇄ JSON** | `#/yaml-json` | Convert between YAML and JSON in either direction. |
| **SQL Formatter** | `#/sql-formatter` | Format SQL queries readably without touching string literals. |
| **CSV ⇄ JSON** | `#/csv-json` | Convert CSV to JSON and JSON to CSV, preserving leading zeros. |
| **XML Formatter** | `#/xml-formatter` | Format and minify XML with validated nesting. |
| **Color Converter** | `#/color-converter` | Convert colors between HEX, RGB, HSL, and HSV. |
| **TOML ⇄ JSON** | `#/toml-json` | Convert between TOML and JSON in either direction. |
| **Timestamp Converter** | `#/timestamp-converter` | Convert between Unix timestamps (seconds/milliseconds) and ISO 8601. |
| **JSON Escape ⇄ Unescape** | `#/json-escape` | Turn text into a JSON string literal or decode one back to text. |
| **JSON → TypeScript** | `#/json-to-typescript` | Generate TypeScript interfaces from a JSON sample. |
| **JSON Schema Generator** | `#/json-schema` | Infer a JSON Schema from sample JSON data. |
| **JSON → SQL INSERT** | `#/json-to-sql` | Generate SQL INSERT statements (and optional CREATE TABLE) from JSON. |
| **CSV → SQL INSERT** | `#/csv-to-sql` | Generate SQL INSERT statements (and optional CREATE TABLE) from CSV. |
| **HTML Formatter** | `#/html-formatter` | Beautify HTML with consistent indentation. |
| **HTML Minifier** | `#/html-minifier` | Remove whitespace and comments from HTML. |
| **CSS Formatter** | `#/css-formatter` | Beautify CSS rules and media queries. |
| **CSS Minifier** | `#/css-minifier` | Minify CSS: strip comments and collapse whitespace safely. |
| **INI ⇄ JSON** | `#/ini-json` | Convert between INI config text and JSON. |
| **Query String ⇄ JSON** | `#/query-string` | Parse URLs/query strings into pairs, or build query strings. |
| **CSV Sort & Filter** | `#/csv-sort-filter` | Sort CSV rows by a column, with optional substring filtering. |
| **CSV Validator** | `#/csv-validator` | Validate CSV text and report ragged rows, duplicate or empty headers. |
| **CSV Formatter** | `#/csv-formatter` | Re-emit CSV with normalized quoting, optional cell trimming, and line endings. |
| **CSV Delimiter Converter** | `#/csv-delimiter` | Convert CSV between comma, semicolon, tab, and pipe delimiters. |
| **CSV Chart (SVG)** | `#/csv-chart` | Turn two CSV columns (label and numeric value) into a standalone SVG bar chart. |
| **CSV Analyzer** | `#/csv-analyzer` | Inspect a CSV: per-column inferred types, missing and distinct counts, numeric stats. |
| **CSV Cleaner** | `#/csv-cleaner` | Clean a CSV: trim cells, remove duplicate and empty rows and columns. |
| **Duplicate Row Finder** | `#/csv-duplicates` | Find duplicated CSV rows and report each with its count, or output the deduped CSV. |
| **Missing Value Analyzer** | `#/csv-missing` | Count missing (empty) values per CSV column as counts and percentages. |
| **Column Splitter** | `#/csv-split-column` | Split one CSV column on a delimiter into suffixed columns. |
| **Column Merger** | `#/csv-merge-columns` | Merge several CSV columns into one joined column. |
| **SQL IN Clause Generator** | `#/sql-in-clause` | Turn a list of values (one per line) into SQL IN clauses, optionally chunked. |
| **JSON → Zod / Go / Rust / Pydantic** | `#/json-to-code` | Generate Zod schemas, Go structs, Rust Serde structs, or Python Pydantic models from JSON. |
| **JS / TS Formatter & Minifier** | `#/js-formatter` | Format JavaScript and TypeScript with Prettier locally, or minify and strip comments/console logs. |

## Encode & inspect (23)

| Tool | Route | Description |
| --- | --- | --- |
| **Unicode Escape ⇄ Text** | `#/unicode-escape` | Encode text as \\uXXXX escapes or decode escapes back to text. |
| **Hex ⇄ Text** | `#/hex-codec` | Encode text as hex bytes or decode hex back to UTF-8 text. |
| **URL Cleaner** | `#/url-cleaner` | Strip utm_*, fbclid, gclid and other tracking parameters from a URL. |
| **UTM Link Builder** | `#/utm-builder` | Build campaign URLs with utm_source, medium, and campaign. |
| **GitHub URL Parser** | `#/github-url-parser` | Parse a GitHub URL into owner, repo, branch, path, and clone links. |
| **Text Encodings** | `#/text-encodings` | Base32, binary, ASCII/octal codes, code points, ROT13, Morse, and Roman numerals. |
| **JWT Generator** | `#/jwt-generator` | Sign a JWT with HS256 from a payload and secret. |
| **TOTP Generator** | `#/totp-generator` | Generate live authenticator (TOTP) codes from a Base32 secret. |
| **ASCII Table** | `#/ascii-table` | All 128 ASCII characters with decimal, octal, and hex codes. |
| **HTTP Status Codes** | `#/http-status` | Look up HTTP status codes by number or name. |
| **MIME Type Lookup** | `#/mime-lookup` | Find the MIME type for a file extension, or extensions for a type. |
| **HTTP Headers Reference** | `#/http-headers` | Look up what common HTTP request and response headers mean. |
| **Encrypt Text** | `#/encrypt-text` | Encrypt text to a JELLY1: string (AES-GCM, password-based). Convenience only, not for secrets at rest. |
| **Decrypt Text** | `#/decrypt-text` | Decrypt a JELLY1: string produced by Encrypt Text (AES-GCM, password-based). |
| **Key Pair Generator** | `#/key-pair-generator` | Generate an RSA, ECDSA, or Ed25519 key pair locally with WebCrypto and export PEM. |
| **User-Agent Inspector** | `#/user-agent` | Parse a User-Agent string for browser, engine, OS, and device. |
| **URL Parser** | `#/url-parser` | Break a URL into protocol, host, port, path, decoded query pairs, and fragment. |
| **Base64 Encoder/Decoder** | `#/base64` | Encode text to Base64 or decode Base64 back to text, Unicode-safe. |
| **URL Encoder/Decoder** | `#/url-codec` | Percent-encode or decode URLs and parse query strings. |
| **JWT Inspector** | `#/jwt-inspector` | Decode and inspect a JWT's header and claims. Decoded is not trusted. |
| **HTML Entity Encoder/Decoder** | `#/html-entities` | Encode characters as HTML entities or decode entities back to text. |
| **Hash & HMAC Generator** | `#/hash-generator` | Generate SHA-1/SHA-256/SHA-384/SHA-512 hashes and HMACs locally. |
| **X.509 / SSL Cert Inspector** | `#/x509-inspector` | Decode PEM/DER X.509 certificates and CSRs locally: subject, issuer, SANs, validity, and SHA-256 fingerprint. |

## Test & compare (11)

| Tool | Route | Description |
| --- | --- | --- |
| **JSON Path Tester** | `#/json-path-tester` | Query JSON with a JSONPath subset: $.a.b[0], [*], and ..name. |
| **Text Extractor** | `#/text-extractor` | Extract emails, URLs, IPs, numbers, hashtags, mentions, and phone numbers. |
| **Semver Checker** | `#/semver-checker` | Compare, validate, and sort semantic versions. |
| **JSON Diff** | `#/json-diff` | Compare two JSON documents structurally, ignoring key order. |
| **Regex Escape** | `#/regex-escape` | Escape text so it matches literally in a regular expression. |
| **Regex Split & Extract** | `#/regex-split-extract` | Split text on a regex, or pull every match / capture group into lines. |
| **Regex Pattern Library** | `#/regex-library` | Look up ready-made regular expressions for common formats such as email and UUID. |
| **Regex Tester** | `#/regex-tester` | Test regular expressions against text, with capture groups and a replace preview. |
| **Diff Checker** | `#/diff-checker` | Show a line-by-line diff of two texts, with a JSON-aware mode. |
| **CSS & XPath Selector Tester** | `#/selector-tester` | Test CSS selectors and XPath queries against HTML or XML markup locally with match extraction. |
| **KeyboardEvent & Shortcut Inspector** | `#/keyboard-inspector` | Inspect live KeyboardEvent properties (key, code, location, modifiers), OS shortcut conflicts, and copyable TS guards. |

## Generate (15)

| Tool | Route | Description |
| --- | --- | --- |
| **Lorem Ipsum Generator** | `#/lorem-generator` | Generate placeholder lorem ipsum paragraphs, sentences, or words. |
| **QR Code Generator** | `#/qr-generator` | Generate a QR code as text blocks from a URL or any input. |
| **HTTP Request Code Generator** | `#/http-code-generator` | Generate curl, fetch, Axios, or HTTPie code from a request. |
| **cURL Converter** | `#/curl-converter` | Turn a cURL command into fetch, Axios, Python, Go, or PHP code. |
| **Mock Data Generator** | `#/mock-data-generator` | Generate synthetic users, orders, products, and payments as JSON, CSV, or SQL. |
| **Gitignore Generator** | `#/gitignore-generator` | Combine .gitignore templates for Node, Python, Go, Rust, and more. |
| **Conventional Commit Builder** | `#/conventional-commit` | Build well-formed conventional commit messages. |
| **Random Number Generator** | `#/random-number` | Secure random integers in any range, optionally unique. |
| **Random Color Generator** | `#/random-color` | Generate random colors as HEX, RGB, or HSL values. |
| **Random Picker** | `#/random-picker` | Pick random lines fairly, without repetition. |
| **Dice Roller** | `#/dice-roller` | Roll dice in NdS notation with an optional modifier. |
| **Git Branch Name Generator** | `#/git-branch-name` | Build a conventional branch name like feat/PROJ-123-add-dark-mode. |
| **UUID & NanoID Generator** | `#/uuid-generator` | Generate UUID v4, UUID v7, and NanoID identifiers. |
| **Password, Passphrase & Secret Key Generator** | `#/password-generator` | Generate crypto-random passwords, passphrases, and secret keys. |
| **Case Converter** | `#/case-converter` | Convert text between camelCase, PascalCase, snake_case, kebab-case, slug, and more. |

## Calculators (30)

| Tool | Route | Description |
| --- | --- | --- |
| **Cron Explainer** | `#/cron-explainer` | Explain a cron expression in English and list its next runs. |
| **Number Base Converter** | `#/number-base-converter` | Convert integers between binary, octal, decimal, and hex. |
| **IP/Subnet Calculator** | `#/ip-subnet-calculator` | Calculate network, broadcast, netmask, and usable host range for an IPv4 CIDR. |
| **Chmod Calculator** | `#/chmod-calculator` | Convert Unix permissions between octal, rwx, and symbolic forms. |
| **Duration Converter** | `#/duration-converter` | Convert durations like 1h30m or 01:30:00 between units and formats. |
| **CIDR Splitter** | `#/cidr-splitter` | Divide a network into equal smaller subnets. |
| **IP Range → CIDR** | `#/ip-range-to-cidr` | Find the smallest set of CIDR blocks covering an IPv4 range. |
| **IPv6 Calculator** | `#/ipv6-calculator` | Expand, compress, and classify IPv6 addresses and prefixes. |
| **IP Converter** | `#/ip-converter` | Show an IPv4 address as integer, hex, binary, and IPv4-mapped IPv6. |
| **Unit Converter** | `#/unit-converter` | Convert length, mass, temperature, speed, area, volume, data, and time. |
| **Percentage Calculator** | `#/percentage-calculator` | Percent-of, what-percent, and percentage change between two numbers. |
| **Date Calculator** | `#/date-calculator` | Differences, business days, and adding or subtracting days between dates. |
| **DateTime Formatter** | `#/datetime-formatter` | Expand a date or Unix timestamp into ISO, RFC 2822, relative, and week formats. |
| **Timezone Converter** | `#/timezone-converter` | Convert a local date-time between world time zones. |
| **Statistics Calculator** | `#/statistics-calculator` | Mean, median, mode, variance, stddev, quartiles, and percentiles. |
| **Number to Words** | `#/number-to-words` | Write numbers out in English words, including decimals and negatives. |
| **GCD & LCM Calculator** | `#/gcd-lcm` | Greatest common divisor and least common multiple of integers. |
| **Prime Checker** | `#/prime-checker` | Check primality, factorize, and find neighboring primes. |
| **Factorial Calculator** | `#/factorial-calculator` | Exact n! for large integers, one per line. |
| **Exponent & Root Calculator** | `#/exponent-calculator` | Raise a number to a power or take its root. |
| **Logarithm Calculator** | `#/logarithm-calculator` | Logarithms in base e, 10, 2, or a custom base. |
| **Modulo Calculator** | `#/modulo-calculator` | Integer quotient and remainder (truncation toward zero). |
| **Fraction Calculator** | `#/fraction-calculator` | Add, subtract, multiply, and divide fractions with mixed numbers. |
| **Quadratic Equation Solver** | `#/quadratic-solver` | Solve ax^2 + bx + c = 0 from three coefficients. |
| **Ratio & Proportion Calculator** | `#/ratio-proportion` | Simplify ratios or solve a:b = c:x proportions. |
| **Weighted Average Calculator** | `#/weighted-average` | Weighted mean from value:weight lines, plus the plain mean. |
| **Resolution Calculator** | `#/resolution-calculator` | Megapixels, aspect ratio, and PPI for a resolution like 1920x1080. |
| **Golden Ratio Calculator** | `#/golden-ratio` | Golden-ratio split of a value with a phi scale. |
| **Time Calculator** | `#/time-calculator` | Add or subtract two durations in any supported format. |
| **Scientific Calculator** | `#/scientific-calculator` | Evaluate math expressions with functions, powers, and constants. |

## Text (16)

| Tool | Route | Description |
| --- | --- | --- |
| **Line Tools** | `#/line-tools` | Dedupe, sort, reverse, trim, shuffle, or number lines of text. |
| **Text Analyzer** | `#/text-analyzer` | Words, sentences, paragraphs, reading time, and averages for any text. |
| **Find & Replace** | `#/find-replace` | Find and replace text with plain or regex search. |
| **Fancy Text** | `#/fancy-text` | Bold, script, bubble, upside-down and other Unicode text styles. |
| **Strip HTML Tags** | `#/strip-html` | Extract plain text from HTML markup, decoding entities. |
| **Word Frequency** | `#/word-frequency` | Count word frequencies and find repeated phrases or doubled words. |
| **String Inspector** | `#/string-inspector` | Inspect code points and UTF-8/UTF-16 bytes per character, or visualize whitespace. |
| **Text Redactor** | `#/text-redactor` | Black out emails, phone numbers, card numbers, IPs, and URLs in text. |
| **Smart Quotes to Straight** | `#/smart-quotes` | Replace curly quotes and apostrophes, en/em dashes, and ellipses with straight ASCII. |
| **Thread Splitter** | `#/thread-splitter` | Split long text into numbered thread posts at word boundaries. |
| **Hashtag Formatter** | `#/hashtag-formatter` | Turn each line of topics into a CamelCase hashtag. |
| **Markdown to HTML** | `#/markdown-to-html` | Convert Markdown to an HTML string. |
| **HTML to Markdown** | `#/html-to-markdown` | Convert HTML to Markdown. |
| **Markdown TOC Generator** | `#/markdown-toc` | Generate a nested table of contents with GitHub anchors from headings. |
| **Markdown Link Extractor** | `#/markdown-links` | Extract inline links, images, and reference definitions from Markdown. |
| **Markdown Formatter** | `#/markdown-formatter` | Normalise Markdown: heading spacing, bullets, blank lines, trailing space. |

## Design (24)

| Tool | Route | Description |
| --- | --- | --- |
| **Contrast Checker** | `#/contrast-checker` | WCAG 2 contrast ratio between foreground and background colors. |
| **CSS Gradient Generator** | `#/gradient-generator` | Build CSS linear, radial, and conic gradients from color stops. |
| **Color Palette Generator** | `#/palette-generator` | Harmonies, shades, tints, and scales from a base color. |
| **CSS Shadow Generator** | `#/shadow-generator` | Layered CSS box-shadow snippets with offsets, blur, and spread. |
| **Border Radius Generator** | `#/border-radius` | Per-corner border-radius CSS with shorthand collapsing. |
| **Type Scale Generator** | `#/type-scale-generator` | Modular typographic scale as rem and px lines. |
| **CSS clamp() Generator** | `#/clamp-generator` | Fluid font sizes and spacing between two viewport widths. |
| **Text Shadow Generator** | `#/text-shadow-generator` | Layered and hard-shadow text-shadow CSS snippets. |
| **Glassmorphism Generator** | `#/glassmorphism-generator` | Frosted-glass card CSS with backdrop blur and translucent borders. |
| **CSS Blob Generator** | `#/blob-generator` | Organic blob shapes with pure border-radius percentages. |
| **CSS Button Generator** | `#/button-generator` | Solid, outline, and soft button CSS snippets. |
| **CSS Unit Converter** | `#/css-units` | px⇄rem, viewport units, grid snapping, aspect ratio, and DPI helpers. |
| **Color Blindness Simulator** | `#/color-blindness-simulator` | Preview colors as they appear under common color-vision deficiencies. |
| **Mesh Gradient Generator** | `#/mesh-gradient-generator` | Layered radial-gradient mesh backgrounds from color lines. |
| **CSS Pattern Generator** | `#/css-pattern-generator` | Seamless background patterns (dots, grid, stripes, checker, diagonal). |
| **CSS Noise Generator** | `#/css-noise-generator` | Film-grain background texture as an inline SVG feTurbulence data URI. |
| **Neumorphism Generator** | `#/neumorphism-generator` | Soft extruded neumorphic shadow from a background color, distance, and blur. |
| **Neo-Brutalism Generator** | `#/neo-brutalism-generator` | Bold neo-brutalist surfaces with thick black borders and hard offset shadows. |
| **SVG Inspector** | `#/svg-inspector` | Inspect an SVG: size, viewBox, dimensions, element counts, ids, and safety warnings. |
| **SVG Optimizer** | `#/svg-optimizer` | Minify an SVG: strip comments and editor (Sodipodi/Inkscape) metadata. |
| **Barcode Generator** | `#/barcode-generator` | Generate a barcode as SVG: EAN-13, UPC-A, or Code 128-B. |
| **Wi-Fi QR Code** | `#/wifi-qr` | Generate a QR code that joins a Wi-Fi network (WPA/WEP/open). |
| **Contact QR Code (vCard)** | `#/vcard-qr` | Generate a QR code holding a vCard 3.0 contact. |
| **CSS Grid & Flexbox Playground** | `#/css-layout-generator` | Generate responsive CSS Grid or Flexbox layouts with alignment, gap, and live previewable HTML/CSS. |

## Files & assets (12)

| Tool | Route | Description |
| --- | --- | --- |
| **Image Compressor** | `#/image-compressor` | Compress PNG, JPEG and WebP assets locally with quality and maximum-dimension controls. |
| **Image Converter** | `#/image-converter` | Convert PNG, JPEG and WebP assets locally with quality and background controls. |
| **Image Resizer** | `#/image-resizer` | Resize PNG, JPEG and WebP assets by dimensions, percentage or density scale. |
| **Image Metadata** | `#/image-metadata` | Inspect EXIF fields and strip metadata from images by clean re-encoding. |
| **Favicon & App Icons** | `#/favicon-generator` | Generate favicon ICO, app icon PNGs, manifest and HTML snippet from one image. |
| **SVG → PNG** | `#/svg-to-png` | Sanitise an SVG and rasterise it to PNG at target sizes with optional background. |
| **Image → Data URI** | `#/image-to-data-uri` | Encode a small image or SVG as a local data URI with CSS and HTML snippets. |
| **HAR Analyzer** | `#/har-analyzer` | Inspect HAR request summaries, headers, sizes and timings locally. |
| **Source Map Explorer** | `#/source-map-explorer` | Inspect Source Map v3 metadata and recover embedded original sources locally. |
| **Checksum Verifier** | `#/file-checksum` | Compute SHA-256, SHA-384 and SHA-512 locally and verify an expected hash. |
| **File Inspector** | `#/file-inspector` | Inspect file type, magic bytes, size, timestamps, dimensions and SHA-256 locally. |
| **ZIP Toolkit** | `#/zip-toolkit` | Create ZIP archives and inspect or extract entries, entirely locally. |
