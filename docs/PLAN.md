# Plan: content quality and the add-content workflow

## Where things stand (Dec 2026)
8 dossiers, all `draft`. 49 claims still flagged `needs_source`, every passage is awaiting transcription, none has an image, and 42 more entities are queued. The bottleneck is writing, not research: the bot produces a skeleton, and each dossier needs 25 sourced sections.

## Part 1: Content quality

**Phase 1: make the existing 8 trustworthy (weeks 1-3)**
1. Clear `needs_source` claims, worst first: Krasue (15), Pontianak (12), Aka Manto (10), La Llorona (6). For each, find the real source or soften or remove the claim.
2. Confirm every source's date, page reference and scan URL (the README admits citations are "to be checked").
3. Transcribe one passage per dossier from a named public-domain scan.
4. Add images by hand or from the reviewed `images/auto` PR. Wrong images are worse than none.
5. Move dossiers to `in-review`, then `verified`, only when `npm run quality` shows 7/7.

**Phase 2: a bar that new content must meet**
- `npm run quality` scores each dossier on 7 checks: no `needs_source`, passages transcribed, at least 2 primary or academic sources, at least 3 versions, at most 5 gap sections, a narrated story, an image.
- `quality.mjs --strict` fails CI if anything marked `verified` falls below the bar.
- Rule: a dossier may go live as `draft` with honest labels, but cannot say `verified` without passing.

**Phase 3: creative quality (the point of the site)**
- Each dossier opens with a told story (the narration), then the evidence. Write the story from the versions, never from invented detail.
- House style sheet: voice, how to hedge ("one version holds..."), how to mark living traditions (the `sensitivity` field), what never to claim.
- Read every story aloud once before release. Cut anything that sounds like Wikipedia.

## Part 2: The add-content workflow

```
request (issue form / manual run / Monday queue)
  -> research bot: relevance-filtered draft + writing brief   -> PR (label research-draft)
  -> validate runs automatically on the PR
  -> editor writes the dossier from the brief, `npm run check`
  -> merge -> Cloudflare builds -> live
  -> daily rebuild keeps "Tonight's telling" / "Entity of the day" rotating
```

**Already built in this change**
- Research bot only accepts a Wikipedia/Wikidata match that is really the entity, drops generic hits, cleans aliases, retries on rate limits.
- `content/drafts/<slug>.brief.md`: schema rules, 25 sections, source template, candidate sources, existing source ids.
- Queue skips any entity whose research branch is open. One stable `images/auto` branch.
- PR creation never fails the run; it prints the exact fix and a compare link.
- `validate` runs on PRs, on main, and is dispatched for bot PRs.

**Next (in order of payoff)**
1. Writing session per entity: paste the brief into your assistant, paste the result into `content/entities/<slug>.json`, run `npm run check`. Target 2 dossiers a week.
2. Add a `needs-review` checklist to the PR template: sources opened, quotes checked, sensitivity checked.
3. Auto-label PRs by quality score so stale drafts are visible.
4. Batch research: one weekly run drafts the next 3 queued entities (cap stays at 3 open PRs).
5. Optional later: a link-rot checker for source URLs (monthly).

## One-time setup checklist
- Settings > Actions > General > Workflow permissions: **Read and write** + **Allow GitHub Actions to create and approve pull requests**.
- Cloudflare Pages: Node 22 (`.node-version` is now in the repo), build `npm run build`, output `dist`. Create a deploy hook and save it as secret `CF_DEPLOY_HOOK`.
- Optional: secret `PR_TOKEN` (a fine-grained PAT) if you want bot PRs to trigger checks natively.
