# Setup: GitHub repo, hosting on your domain, automation

## 1. Create the repository
```bash
cd forbidden-archive
git init -b main && git add . && git commit -m "Launch: The Forbidden Archive"
git remote add origin git@github.com:<you>/<repo>.git
git push -u origin main
```
`package-lock.json` is included, so `npm ci` works in Actions.

## 2. Host on Cloudflare Pages (recommended for your setup)
1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pick this repo.
2. Build settings: **Framework preset** None · **Build command** `npm run build` · **Build output directory** `dist` · **Production branch** `main`.
3. Environment variables (Production and Preview): `NODE_VERSION` = `22` and `CUSTOM_DOMAIN` = `dark.kritzaar.online` (no `https://`; used for canonical URLs and the sitemap).
4. **Custom domains → Set up a custom domain** → enter `dark.kritzaar.online`. Because `kritzaar.online` is the main domain and `dark` is a subdomain, you only add this one hostname; the rest of `kritzaar.online` is untouched: if the domain's DNS is already on Cloudflare Cloudflare creates the `dark` CNAME record (pointing to `<project>.pages.dev`) and the certificate for you; HTTPS is automatic. If DNS is elsewhere, add that CNAME yourself or move the zone to Cloudflare.
5. Every push to `main` deploys; every pull request (including research drafts) gets a **preview URL**, which is handy for reviewing a draft.

The build also writes `_headers` (security headers, long caching for `/assets/`) and `404.html`, which Cloudflare Pages uses automatically. GitHub Pages is not needed; `deploy.yml` is a manual fallback only.

## 3. Quality gate before deploys
Cloudflare builds whatever lands on `main`. The `Validate pull request` workflow runs the content rules on every PR, so protect `main` (Settings → Branches → require a PR and the `validate` check). Then nothing reaches Cloudflare unverified.

## 4. Allow the research bot to open pull requests
Repo → **Settings → Actions → General → Workflow permissions**: select **Read and write permissions** and tick **Allow GitHub Actions to create and approve pull requests**. Then optionally protect `main` (require a PR review), so nothing publishes unverified.

Create the label `approved` once (used to let a maintainer approve research requests from outsiders).

## 5. How content gets made (zero tokens)
| Trigger | What happens |
|---|---|
| **Actions → Research a dossier → Run workflow** | Type an entity name; a research-draft PR appears in a few minutes. |
| **New issue → Request a dossier** | Issues from owners/collaborators start research automatically; for anyone else a maintainer adds the `approved` label. |
| **Weekly queue** (Mondays 03:30 UTC) | Takes the next item from `content/queue.json`. Pauses while 3 or more drafts are unreviewed. |

The engine (`scripts/research.mjs`) queries free public APIs (Wikipedia/Wikidata for aliases and languages, Internet Archive, Library of Congress, Project Gutenberg incl. passage snippets, Open Library, Wikisource, Crossref). It writes `content/drafts/<slug>.json` and a PR checklist. It does **no** writing of dossier prose. A person (or you, in a chat with an assistant of your choice) does synthesis and verification in the PR.

Finishing a draft:
```bash
git fetch && git checkout research/<slug>
npm run promote -- <slug>      # moves it to content/entities/
# fill all 25 sections, add sources to content/sources.json, add case files
npm run check                  # must pass
git commit -am "Dossier: <name>" && git push     # merge the PR → Cloudflare redeploys
```

## 6. Day-to-day
`npm run check` before pushing. The `/admin/` page on the live site shows completeness, claims needing sources, queue and drafts.

## Updates (Dec 2026)
- Set `repo` in `site.config.json` (done: `kartikmanarse18-lgtm/KritzaarDark`). Cloudflare does not set `GITHUB_REPOSITORY`, so the config value is what the site's GitHub links use.
- Node 22 is pinned via `.node-version` / `.nvmrc`.
- Daily rebuild: add the Cloudflare deploy hook URL as repo secret `CF_DEPLOY_HOOK`.
- See `docs/PLAN.md` for the content and workflow roadmap.
