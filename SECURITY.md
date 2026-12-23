# Security Policy

DevNook processes everything locally in the browser and has no server, database, or user accounts. Even so, client-side vulnerabilities matter — especially around SVG sanitisation, ZIP parsing, DOM rendering, ReDoS, and WebCrypto verification.

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.x` (latest on `main`) | Yes |

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, report it privately using **GitHub Security Advisories**:
1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Include a clear description, affected tool(s), reproduction steps, and (if applicable) a safe minimal test fixture.

Do not include real credentials, JWTs, cookies, or private files in your report.

## In-Scope Examples

- Any path allowing XSS / HTML or script execution from pasted text, uploaded files, HAR captures, source maps, or SVGs
- Bypasses of resource limits or safety guards (ZIP bombs, path traversal in ZIP exports, pixel/byte limits)
- Unexpected outbound network requests or leakage of user data into URLs, `localStorage`, or service-worker caches
- Incorrect JWT signature verification or cryptographic bugs

## Response Targets

We aim to acknowledge reports within **72 hours** and share a fix or mitigation plan as soon as the issue is confirmed.
