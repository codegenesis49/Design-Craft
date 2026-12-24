# Crawling, redirects and bot protection (itcraftlab.uk)

Reviewed 2026-12-20 against the live site and this repository.

## What ships in this change

| Item            | File                                                                                                | Notes                                                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| robots.txt      | `public/robots.txt`                                                                                 | Allows all crawlers, points to the sitemap. Guidance only, not a security control.                                            |
| Sitemap         | `public/sitemap.xml`                                                                                | Lists the crawlable public URLs: `/`, `/formcraft/`, `/cybercraft/` and its mission pages.                                    |
| Favicon         | `public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-192/512.png`, `site.webmanifest` | The header brand mark (white layers icon on `#4054d8`).                                                                       |
| Head tags       | `index.html`                                                                                        | Title, description, canonical, link preview tags (`share.jpg`), `WebSite` structured data for Google's site name, and a no-JavaScript summary. Each page in the sitemap has its own title, description and canonical (checked by `src/tests/search-tags.test.ts`). |
| Branded 404     | `public/404.html`                                                                                   | Netlify serves it for any unknown path, with `noindex`.                                                                       |
| Sensitive paths | `netlify.toml`                                                                                      | Forced 404 for `/.env`, `/.git/*`, `/src/*`, `/supabase/*`, `/scripts/*`, `/node_modules/*`, `package*.json`, `netlify.toml`. |
| Headers         | `netlify.toml`                                                                                      | `nosniff`, `Referrer-Policy`, long cache for hashed `/assets/*`, correct types for robots/sitemap.                            |

## Findings

**Redirects.** `http://itcraftlab.uk/` makes one 301 hop to `https://itcraftlab.uk/` and HTTPS sends HSTS for a year. That is already the shortest chain. The `www` host could not be tested from the review machine, so check it in Netlify (Domain management): `www.itcraftlab.uk` should be a domain alias that goes straight to `https://itcraftlab.uk/` in one hop, and `http://www` should not hop through `https://www` first. The `*.netlify.app` address should also redirect to the primary domain so it is not indexed as a duplicate.

**404 and sensitive files.** Only `dist/` is published, so `.env`, `.git`, source and Supabase files are not on the site. The live site already returns 404 for them and for unknown paths (Netlify's default page). The forced rules are a safety net if a file is ever copied into `dist/` by mistake. 404 is used rather than 403 so a probe can't tell whether a path exists. The committed `.env` only holds the Supabase URL and publishable key, which are public by design and already in the built JavaScript.

**Hash routes and SEO.** The app uses `HashRouter`, so `/#/about`, `/#/curriculum` and similar are one page to search engines. Only `/` can be indexed for the main app. Moving to `BrowserRouter` with a Netlify SPA fallback would make each public page indexable, but it touches every link and deep link, so it is a separate piece of work.

**Bot traffic.** The site is static, so bots mostly cost bandwidth. The real abuse targets are on Supabase: sign-up/sign-in, password reset, the ITCraft Live join RPC and the whiteboard. Netlify request logs and analytics are not available from this repository, so the traffic itself was not reviewed. Check Netlify > Logs & metrics > Analytics (or Observability) for top paths and user agents.

## Rate-limiting options

1. **Supabase Auth (recommended first).** Authentication > Rate Limits: keep sign-up, sign-in, OTP and password-reset limits low. Turn on CAPTCHA (Cloudflare Turnstile or hCaptcha) under Authentication > Attack Protection, which the security review package already expects before anonymous sign-ins are enabled. Enable leaked-password protection.
2. **Supabase RPCs.** The security package already caps guest whiteboard hosts and logs failed joins. Keep those caps when it is applied.
3. **Netlify code-based rate limits.** Available on every plan through `[redirects.rate_limit]` in `netlify.toml` (2 rules on Free/Starter/Personal, 5 on Pro). Not enabled here on purpose: limits are per IP, and a whole school often shares one IP, so a classroom loading the site at once could be blocked with 429s. If one is added, scope it narrowly and set it high (for example a few thousand requests a minute per IP).
4. **Netlify UI rules and firewall traffic rules** need the Enterprise plan.

## Search engines

Nothing blocks legitimate crawlers. After deploy, submit `https://itcraftlab.uk/sitemap.xml` in Google Search Console and Bing Webmaster Tools. Blocking AI training crawlers (for example `GPTBot`, `CCBot`, `Google-Extended`) in `robots.txt` is an optional policy choice; well-behaved crawlers respect it, others ignore it.
