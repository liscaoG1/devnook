# Contributing to DevNook

Thanks for your interest in contributing! DevNook stays fast and trustworthy by keeping every tool client-side, minimal, well-tested, and strictly private.

## Prerequisites

- **Node.js 22.12+** (see `.nvmrc`)
- **npm**

## Local Setup

```bash
git clone https://github.com/liscaoG1/devnook.git
cd devnook
npm install
npm run dev      # dev server with HMR (service worker disabled)
```

## Checks Before Opening a PR

```bash
npm test         # unit test suite (Vitest)
npm run build    # strict TypeScript check + production build
```

Also verify the privacy invariants (enforced in CI):
- Never add network calls (`fetch`, `XMLHttpRequest`, beacons, third-party CDNs/analytics).
- Never touch `localStorage` outside `src/app/store.ts`.
- Never write user content to `location.hash` or URL query parameters.
- Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, or `new Function`.
- Keep heavy dependencies lazy-loaded (`import(...)`) so the initial bundle stays small.

## Adding a New Tool

### Text Tool (`src/tools/`)
1. Create `src/tools/<tool-id>.ts` exporting a default `ToolModule` (`id`, `name`, `category`, `description`, `keywords`, `sample`, `options`, `transform`).
2. Add co-located unit tests in `src/tools/<tool-id>.test.ts` covering happy paths, edge cases, and error states.
3. Add a `kind: 'text'` entry to `src/app/registry.ts` using a dynamic `import()`.
4. Update `docs/TOOLS.md` and registry/category/search tests if exact counts are asserted.

### File Tool (`src/files/tools/`)
1. Create `src/files/tools/<tool-id>.ts` exporting a default `FileToolModule` implementing `mount(container, context)` and returning `{ destroy() }`.
2. Reuse shared helpers in `src/files/` (`guards.ts`, `paths.ts`, `downloads.ts`, `dropzone.ts`, `fileUi.ts`, `layout.ts`).
3. Ensure object URLs are revoked and workers are terminated in `destroy()`.
4. Register the entry in `src/app/registry.ts` with `kind: 'file'`.

## Commit & PR Style

- Keep pull requests focused on one fix, tool, or improvement.
- Use clear imperative commit messages (`feat: ...`, `fix: ...`, `docs: ...`).
- For visual or layout changes, include before/after screenshots (light & dark if relevant).
- Never paste real secrets, tokens, cookies, or personal HAR files into issues or PRs.
