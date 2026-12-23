## Summary

<!-- What changed and why? Keep PRs focused on a single fix, tool, or improvement. -->

## Checklist

- [ ] `npm test` passes
- [ ] `npm run build` succeeds with zero TypeScript errors
- [ ] No network calls, `localStorage` usage outside `src/app/store.ts`, URL hash writes from tools, or unsafe HTML/eval sinks
- [ ] Heavy dependencies (if any) are lazy-loaded in separate chunks
- [ ] Documentation updated (`docs/TOOLS.md`, `README.md`, etc.) if adding/changing a tool or limit
- [ ] Screenshots attached for UI/layout changes (light & dark if applicable)
