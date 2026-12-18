---
name: creator-studio
description: Start here for any video or social content made with Morpheus Creator Studio (Nguzo → Creator Studio, tools/video). Picks the right format and skill (explainer, social cut, mini-drama series, render and publish) and holds the rules every production follows: in-house first, approved copy only, cost approval, public-repo caution. Use when the user asks to make, plan, script, render, post or batch any video, reel, short, TikTok, explainer, ad, series or episode.
---

# Creator Studio

Creator Studio is Morpheus's production workspace. It has two halves:

| Half | Where | What it does |
|---|---|---|
| **Workspace** | Nguzo → Creator Studio (`src/modules/studio/`, tables `studio_project`, `studio_asset`, `studio_task`, `studio_render_job`) | Projects, asset vault, production queue, render queue |
| **Renderer** | `tools/video/` | Script JSON → narrated, captioned MP4s (9:16 and 16:9), thumbnails and an `.srt`. Piper voice, HTML scenes, ffmpeg. Costs nothing. |

Copy comes from **Campaign Studio** (`src/modules/growth/CampaignStudio.jsx`): a draft is written, a super_admin approves it, and an approved video asset becomes a Creator Studio project with one press.

## Pick the format, then the skill

| The user wants | Format | Skill |
|---|---|---|
| Explain a product, offer, process or idea | Explainer, 30–90 s, 16:9 + 9:16 | `creator-studio-explainer` |
| Reels / TikTok / Shorts, cutdowns, hooks, a week of posts | Social cut, 7–45 s, 9:16 first | `creator-studio-social-cuts` |
| A recurring story with characters and episodes | Mini-drama series, 30–90 s episodes, 9:16 | `creator-studio-mini-drama` |
| Render, queue, file in the vault, post, fix a failed render | Pipeline | `creator-studio-render` |

Most requests use two: a writing skill, then `creator-studio-render`.

## Rules for every production

1. **In-house first.** The renderer, Piper voices and the vault cost nothing. Use them before anything else. A step that would cost money (AI image or video generation, paid voices, GPU rendering, AgentOpus credits) needs a cost estimate shown to the user and their approval, **per job**, before it runs. Never spend credits to "test".
2. **Approved copy only.** Narration and on-screen text come from an approved Campaign Studio draft. When the user gives new copy, write it as a draft for approval. Don't render unapproved copy into a video that will be posted. Internal tests and templates are fine.
3. **This repository is public.** Anything committed (scripts, art under `tools/video/assets/`, series bibles) can be read by anyone before release. Ask before committing unreleased story material, characters or campaign copy. Never commit keys; `STUDIO_AGENT_KEY` lives only in Supabase and GitHub secrets.
4. **Nothing posts without a person.** Render and file results freely. Scheduling or publishing to a public channel needs the user's go-ahead for that post.
5. **Sensitive subjects.** Finance, health, legal, children and incarceration carry extra care. Keep the brand's disclaimer and don't promise outcomes. For children's content, follow the safeguarding rules in that series' bible (for example `still-here/SERIES_BIBLE.md`).

## The pipeline at a glance

```
Brief → Campaign Studio draft → approval → Creator Studio project
      → script JSON (tools/video/scripts/<name>.json) → npm run check
      → render (local, render/** branch, or Render queue) → asset vault
      → final cut on the project → post with the draft's tracked link
```

## Quick commands

```bash
cd tools/video && npm install && npm run setup          # once
npm run check -- scripts/<name>.json                    # finds problems in seconds
npm run render -- scripts/<name>.json                   # about 1–3 min per format
```

Starting points: `tools/video/templates/explainer.json` (any brand) and `tools/video/templates/mini-drama-episode.json`. The full field reference is `tools/video/README.md`.

## What the renderer can and cannot make

**Can:** typographic and diagram scenes in any brand's colours and logo; full-frame story art from the vault with slow camera moves; multi-voice dialogue (7 voices plus 904 LibriTTS speakers); burned-in captions with speaker names; silent beats; title and cliffhanger cards.

**Cannot (yet):** generate images or footage, lip-sync, animate characters, add music. For art, use the user's own art or vault assets first. Paid generation goes through rule 1. When a request needs one of these, say what the in-house version looks like and what the paid version would cost, and let the user choose.
