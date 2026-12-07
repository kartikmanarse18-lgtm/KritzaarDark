# Automation: what runs by itself

You upload files to `main`. Everything else is automatic.

| When | What happens |
|---|---|
| Any push to `main` | **Validate** runs (tests, content validation, build, link check). Cloudflare builds and deploys. If main fails validation, an issue is opened. |
| Mon and Thu | **Research queue** picks the next queued entity, researches it (tradition-aware sources, native-script names), validates the draft, opens a PR and **merges it**. Drafts are never published. Pauses while `DRAFT_CAP` (default 6) drafts are waiting to be written up. |
| Wed (and on demand) | **Images** collects up to 8 open-licence images per entity, validates and builds, opens one PR and **merges it**. |
| Daily | **Daily rebuild** calls the Cloudflare deploy hook so "Tonight's telling" and "Entity of the day" rotate. |
| Any failure | One open issue per failing automation ("Automation failed: ..."). GitHub emails you if notifications are on. |

## The one step that is still yours
A research draft becomes a live dossier only when someone writes it (see `content/drafts/<slug>.brief.md`, then `npm run promote -- <slug>`). Nothing unverified is published automatically.

## Switches (Settings > Secrets and variables > Actions > Variables)
- `AUTO_MERGE_IMAGES=false`: images open a PR for you to review first (default: merge automatically).
- `AUTO_MERGE_DRAFTS=false`: research drafts wait for you to merge (default: merge automatically).
- `DRAFT_CAP=10`: how many unwritten drafts are allowed before research pauses.

## Rejecting a bad image after it went live
Delete its file in `content/images/`. The build ignores entries whose file is missing and the bot never fetches that title again.

## Requirements
Settings > Actions > General: Workflow permissions = Read and write, and "Allow GitHub Actions to create and approve pull requests" ticked. Do not enable branch protection that requires reviews, or auto-merge will leave PRs open (it then explains why in the job summary).
