# Whysly landing page

The marketing site for Whysly. It's one page: hero, the problem, demo video, how it works, features, use cases, language packs, architecture and FAQ. It's built with Next.js 16, Tailwind 4 and `react-icons` (Material Design icons). The 3D objects in `public/art/` were generated with Higgsfield and cut out to transparent WebP.

## Run it locally

```bash
cd site
npm install
npm run dev        # http://localhost:3000
npm run build      # production build, same as Vercel runs
```

## Deploy to Vercel

The site is fully static. It needs no server code and no secrets. `vercel.json` in this folder sets the framework, the install and build commands, security headers and image caching. It also skips a deploy when a commit didn't touch `site/`.

### From the dashboard (works with a private repo)

1. In Vercel, choose **Add New → Project** and import `Sohaib-Sarwar/Whysly`. Allow Vercel's GitHub app to access the private repo when asked.
2. Set **Root Directory** to `site`. The desktop app lives in the repo root and isn't deployed.
3. Optional: add the environment variable `NEXT_PUBLIC_DOWNLOAD_URL` (see below).
4. Click **Deploy**. Later pushes to `main` that change `site/` deploy automatically.

### From the CLI

```bash
npm i -g vercel
cd site
vercel login
vercel            # first run links the project and gives a preview URL
vercel --prod     # publish to production
```

## Download button

The **Download for Windows** buttons use `NEXT_PUBLIC_DOWNLOAD_URL`. Until it's set, they scroll to the download section at the bottom of the page.

The installer is about 160 MB, which is too large to serve from the site itself. While the repo is private, links into it (including its Releases) only work for people signed in with access. Visitors would get a 404. So for a public download, put the installer somewhere public, then add the link in Vercel → Project → Settings → **Environment Variables**:

```
NEXT_PUBLIC_DOWNLOAD_URL=https://example.com/Whysly-Setup-1.0.0.exe
```

Good places for it are a release in a separate public repo, Vercel Blob, Cloudflare R2 or Google Drive with a direct link. Redeploy after adding the variable, because its value is built into the page.

## Editing

| What | Where |
|---|---|
| Prices, plan features, FAQ answers | `src/lib/site.ts` |
| Page sections and copy | `src/app/page.tsx` |
| Colours, type, layout, animations | `src/app/globals.css` |
| Price count-up animation | `src/components/CountUp.tsx` |
| App screenshots | `public/shots/` (captures of the real app windows) |
| Background and floating 3D art | `public/art/` |

Design decisions and the rules the page follows are written down in `DESIGN.md`.
