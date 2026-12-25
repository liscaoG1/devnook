# Zero-JS Traffic & Search Visibility

DevNook ships **zero** client-side analytics scripts, cookies, or third-party tracking requests. To measure real users and search demand without compromising that privacy boundary:

## 1. Google Search Console (Zero Client JS)

Every production build generates:
- `robots.txt` pointing to `https://liscaoG1.github.io/devnook/sitemap.xml`
- `sitemap.xml` listing the home page, `/all-tools/`, `/pipelines/`, and all 165 individual `/tools/<id>/` landing pages with unique titles, meta descriptions, canonical links, and Open Graph tags.

To see search impressions, clicks, CTR, and which tools rank:
1. Open [Google Search Console](https://search.google.com/search-console) and add `https://liscaoG1.github.io/devnook/` as a URL-prefix property.
2. Verify ownership using the static HTML verification file (place it in `public/` so Vite copies it cleanly — zero client JS).
3. Submit `https://liscaoG1.github.io/devnook/sitemap.xml` under **Sitemaps**.

## 2. Edge-Only Request Counts (Optional Custom Domain)

GitHub Pages does not expose HTTP access logs for `*.github.io`. If you later attach a custom domain behind Cloudflare's free DNS proxy:
- Cloudflare reports aggregate edge requests, unique visitors, and bandwidth at the CDN edge with **no** client-side script injection (disable Cloudflare Web Analytics' JS beacon if you want to keep the client 100% zero-network).
