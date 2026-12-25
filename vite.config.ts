import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { defineConfig } from 'vitest/config';
import { TOOLS } from './src/app/registry';

const SITE_ORIGIN = 'https://liscaoG1.github.io/devnook';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStaticRouteHtml(
  template: string,
  base: string,
  opts: {
    title: string;
    description: string;
    canonicalUrl: string;
    heading: string;
    subline: string;
  },
): string {
  const normBase = base.endsWith('/') ? base : `${base}/`;
  const title = escapeHtml(opts.title);
  const desc = escapeHtml(opts.description);
  const canonical = escapeHtml(opts.canonicalUrl);
  const heading = escapeHtml(opts.heading);
  const subline = escapeHtml(opts.subline);

  return template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${desc}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
      `<link rel="canonical" href="${canonical}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:url" content="${canonical}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${desc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${desc}" />`,
    )
    .replace(/href="\.\/icon\.svg"/g, `href="${normBase}icon.svg"`)
    .replace(/href="\.\/icon-192\.png"/g, `href="${normBase}icon-192.png"`)
    .replace(/href="\.\/manifest\.webmanifest"/g, `href="${normBase}manifest.webmanifest"`)
    .replace(
      '<div id="app"></div>',
      `<div id="app"><main style="max-width:720px;margin:40px auto;padding:0 16px;font-family:system-ui,sans-serif"><h1>${heading}</h1><p>${subline}</p><p>${desc}</p><p><a href="${normBase}">Browse all ${TOOLS.length} DevNook tools</a></p></main></div>`,
    );
}

function seoStaticPagesPlugin(): Plugin {
  let config: ResolvedConfig | null = null;

  return {
    name: 'devnook-seo-static-pages',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    closeBundle() {
      if (!config) return;
      const outDir = resolve(config.root, config.build.outDir);
      const indexPath = join(outDir, 'index.html');
      let template: string;
      try {
        template = readFileSync(indexPath, 'utf8');
      } catch {
        return;
      }

      const urls: Array<{ loc: string; priority: string }> = [
        { loc: `${SITE_ORIGIN}/`, priority: '1.0' },
        { loc: `${SITE_ORIGIN}/all-tools/`, priority: '0.9' },
        { loc: `${SITE_ORIGIN}/pipelines/`, priority: '0.8' },
      ];

      // Static collection pages + 404 fallback
      for (const page of [
        {
          dir: 'all-tools',
          title: `All ${TOOLS.length} Developer Tools — DevNook`,
          description: `Browse all ${TOOLS.length} private, offline-first developer utilities in DevNook.`,
          canonicalUrl: `${SITE_ORIGIN}/all-tools/`,
          heading: `All ${TOOLS.length} Developer Tools`,
          subline: '100% client-side, zero uploads, zero analytics.',
        },
        {
          dir: 'pipelines',
          title: 'Saved Pipelines — DevNook',
          description:
            'Chain multiple local developer tools into reusable recipes and run them in memory with JSON import/export.',
          canonicalUrl: `${SITE_ORIGIN}/pipelines/`,
          heading: 'Saved Pipelines',
          subline: 'Reusable multi-step tool recipes — runs locally in memory.',
        },
      ]) {
        const dirPath = join(outDir, page.dir);
        mkdirSync(dirPath, { recursive: true });
        writeFileSync(
          join(dirPath, 'index.html'),
          renderStaticRouteHtml(template, config.base, page),
        );
      }

      writeFileSync(join(outDir, '404.html'), template);

      // Per-tool static HTML pages for search engine indexing
      for (const tool of TOOLS) {
        const toolDir = join(outDir, 'tools', tool.id);
        mkdirSync(toolDir, { recursive: true });
        const canonicalUrl = `${SITE_ORIGIN}/tools/${tool.id}/`;
        urls.push({ loc: canonicalUrl, priority: '0.8' });

        writeFileSync(
          join(toolDir, 'index.html'),
          renderStaticRouteHtml(template, config.base, {
            title: `${tool.name} — DevNook`,
            description: tool.description,
            canonicalUrl,
            heading: tool.name,
            subline: `${tool.category} · Runs 100% locally in your browser`,
          }),
        );
      }

      const sitemapXml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
          (u) =>
            `  <url><loc>${escapeHtml(u.loc)}</loc><priority>${u.priority}</priority></url>`,
        ),
        '</urlset>',
        '',
      ].join('\n');
      writeFileSync(join(outDir, 'sitemap.xml'), sitemapXml);
    },
  };
}

export default defineConfig({
  plugins: [seoStaticPagesPlugin()],
  test: {
    environment: 'node',
    isolate: false,
    include: ['src/**/*.{test,spec}.ts'],
  },
});
