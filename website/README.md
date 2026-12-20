# Athar website

The public landing page for **Athar (أثر)**: a single static page built with Next.js 16, React 19, TypeScript and Tailwind CSS v4.

It is deliberately separate from the application in `../frontend`. It has no backend, no database, no authentication, and no connection to any Athar deployment (including Lycans' own). Everything it shows is static content and demo-data screenshots.

## Local development

Requires Node.js 20+.

```bash
cd website
npm install
npm run dev          # http://localhost:3000
```

Before merging:

```bash
npm run lint
npm run build        # also the type-check
```

## Editing content

All copy, links, the feature list, the roadmap and screenshot metadata live in **[`content/site.ts`](content/site.ts)**. Most updates don't need any component changes.

Rules for editing it:

- **Features:** only list something under `features` once it's merged on `main`. Anything that isn't shipped yet goes under `roadmap`, which the page labels "Planned — not available yet". Keep `roadmap` in step with `docs/VISION.md` §41.
- **Links:** every external link must point to a destination you have opened.
- **No claims you can't back up:** no testimonials, customer logos, usage numbers or hosted/subscription offers.

| What | Where |
|---|---|
| Copy, links, features, roadmap | `content/site.ts` |
| Colors / theme tokens (light default + dark) | `app/globals.css` (`:root` and `[data-theme="dark"]`) |
| Page sections | `components/sections/*.tsx`, in order in `app/page.tsx` |
| Relationship graph (Fig. 3) | `components/sections/Solution.tsx` |
| Logo mark | `components/Logo.tsx` and `app/icon.svg` (favicon) |
| Social card | `app/og.png/route.tsx` (generated at build time as `og.png`) |
| Metadata, fonts | `app/layout.tsx` |

## Production domain

The site's public URL comes from one environment variable:

```bash
NEXT_PUBLIC_SITE_URL=https://athar.example.org   # no trailing slash
```

It drives the canonical URL, Open Graph/Twitter URLs, `sitemap.xml`, `robots.txt` and the JSON-LD `url`. If it isn't set, those fall back to `http://localhost:3000`. **Set it before the production build**, because the value is inlined at build time.

Setting up a domain:

1. Pick the hostname, e.g. `athar.lycansteam.com` (a subdomain) or a dedicated domain.
2. Set `NEXT_PUBLIC_SITE_URL` to it in the hosting provider's environment settings (or in `.env.production`), then rebuild.
3. Point DNS at the host:
   - **GitHub Pages:** add the domain under the repo's *Settings → Pages → Custom domain*, create the `CNAME` record GitHub shows you, and tick *Enforce HTTPS*. The workflow picks the new URL up on its next run.
   - **Own server:** an `A`/`AAAA` record to the server, and HTTPS via your reverse proxy (see below).
4. Check `https://<domain>/robots.txt`, `/sitemap.xml` and `/og.png`, and test the link in a social-card validator.

This site must **not** share a hostname with a real Athar instance, and must never link to Lycans' private deployment.

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` writes a plain static site to `out/`. Images are served unoptimised (`images.unoptimized`), since static hosts have no image server.

**GitHub Pages (what this repo uses):** `.github/workflows/website.yml` builds `website/` on every push to `main` that touches it, and publishes `out/` to Pages. One-time setup: *Settings → Pages → Build and deployment → Source: GitHub Actions*.

- Without a custom domain the site is served at `https://<org>.github.io/<repo>/`. The workflow passes that path to the build as `NEXT_PUBLIC_BASE_PATH` (it becomes Next's `basePath`), and local image paths go through `asset()` in `content/site.ts`, because `next/image` doesn't add `basePath` to `src` on its own.
- With a custom domain, `NEXT_PUBLIC_BASE_PATH` is empty and the site is served from the root. This is the better setup: `robots.txt` only counts at a domain's root, and the URL is easier to share.

To check a project-path build locally:

```bash
cd website
NEXT_PUBLIC_BASE_PATH=/Athar NEXT_PUBLIC_SITE_URL=https://<org>.github.io/Athar npm run build
preview=$(mktemp -d) && cp -r out "$preview/Athar"
npx serve "$preview"   # then open http://localhost:3000/Athar/
```

On Git Bash for Windows, prefix the build with `MSYS2_ENV_CONV_EXCL=NEXT_PUBLIC_BASE_PATH`, or it rewrites `/Athar` into a Windows path.

**Any other static host** (Netlify, S3, nginx): upload `out/` after building with `NEXT_PUBLIC_SITE_URL` set.

The screenshots are PNGs of about 0.25–0.5 MB each. Converting them to WebP would cut the page weight noticeably.

## Screenshots and assets

### Currently used

Taken from a demo instance with **fictional** people and records (`seed_demo_content` and `seed_training_demo_content`, plus a hand-written post-mortem article). The older set in `docs/marketing/screenshots/` shows the previous interface and is only used by the marketing posts and the repository README.

| File | Used in |
|---|---|
| `public/screenshots/light-hero.png` | Hero (Fig. 1), Showcase "Article", social card |
| `public/screenshots/light-failure.png` | Showcase "Failure record" |
| `public/screenshots/light-components.png` | Showcase "Components" |
| `public/screenshots/light-search.png` | Showcase "Search" |
| `public/screenshots/light-course.png` | Showcase "Training" |
| `public/screenshots/light-test-data.png` | Showcase "Engineering data" |
| `public/screenshots/light-mobile-article.png` | Showcase, phone figure (Fig. 5) |
| `public/screenshots/light-mobile-report.png` | Showcase, phone figure (Fig. 6) |
| `public/screenshots/light-dashboard.png` | Showcase "Dashboard" |

### Still needed from the Athar application

Capture these from a demo instance seeded with fictional data, at 1600×1000 CSS px with 2× device scale (3200×2000 files) to match the existing set:

1. **Dark-theme versions** of the article and component screenshots, for visitors who switch the page to dark.
2. **Arabic / RTL view** of an article or the dashboard, to show the bilingual support.
3. **Project detail page** showing linked components, failures and tests.
4. **SOP detail page.**
5. **Q&A question page** with an accepted answer.
6. **Knowledge browse page** (categories/tags).
7. **Related-content link picker** (adding a relation), to show how links are made.

Checklist for every screenshot: fictional names only, no real emails, no profile photos, no internal or private documents, no production hostname in the browser bar (the site's frame shows "athar · demo instance" instead of a URL).

### Brand assets

- **Logo:** there is no official Athar logo yet. `components/Logo.tsx` and `app/icon.svg` use a placeholder mark (three linked nodes fading along a diagonal, for a *trace* / أثر). Replace both together once a real logo exists. An SVG is preferred, plus a 512×512 PNG for `app/apple-icon.png`.
- **Fonts:** Inter, JetBrains Mono and Newsreader Italic are self-hosted from `app/fonts/` (the same files the app uses). IBM Plex Sans Arabic (for "أثر") is loaded through `next/font/google`, which downloads it at build time, so the build machine needs internet access or the font falls back to the system Arabic font.
