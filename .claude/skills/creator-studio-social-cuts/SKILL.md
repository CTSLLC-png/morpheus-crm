---
name: creator-studio-social-cuts
description: Make short vertical social videos (Reels, TikTok, YouTube Shorts, LinkedIn and Facebook video) with Morpheus Creator Studio. Covers hooks, platform lengths and specs, cutting an approved explainer into shorts, batching a week of posts, captions and thumbnails, and the post copy and tracked link for each platform. Use for "make a reel", "turn this into shorts", "a week of TikToks", hooks, cutdowns and social posting plans.
---

# Social cuts

Short vertical video for social feeds. House rules are in the `creator-studio` skill. Rendering and posting are in `creator-studio-render`.

## Platform cheat sheet

| Platform | Best length | Output | Notes |
|---|---|---|---|
| TikTok | 15–35 s | `9x16` 1080×1920 | Hook in the first second; captions on |
| Instagram Reels | 15–30 s | `9x16` | Keep text out of the bottom 20% and the right edge, where the buttons sit |
| YouTube Shorts | 20–45 s (under 60) | `9x16` | Title matters; upload the `.srt` too |
| LinkedIn | 30–60 s | `9x16` or `16x9` | Calmer, more professional hook; most viewers watch muted |
| Facebook feed | 15–45 s | `9x16` or a 1080×1350 4:5 output | Add `{ "name": "4x5", "width": 1080, "height": 1350 }` to `outputs` |

The renderer keeps captions in the lower middle, clear of the side buttons. Every output has captions burned in, because most feed viewing is muted.

## Hooks: the first scene decides everything

Make the first scene a `title`, `stat` or `quote` whose `vo` is one sentence of 3 seconds or less. Patterns that work:

| Pattern | Example shape |
|---|---|
| Call out the viewer | "If you're paying for X every month, watch this." |
| Surprising number | `stat` scene: the number, then what it means |
| Myth / fact | `compare` scene with left "What you heard" and right "What's true" |
| Before / after | `compare`, or two `title` scenes |
| The question | "Why does nobody explain Y?" |
| Open loop | "The third one is the one nobody does." |

Write three hooks for every short, show them to the user, and keep the strongest. Hook A/B tests are cheap here: same script, different first scene, two renders.

## Cutting a short from an approved explainer

No new copy means no new approval:

1. Copy the explainer script to `scripts/<name>-short-<n>.json`.
2. Keep the hook scene, the one or two strongest middle scenes, and the endcard. Aim for 3–5 scenes.
3. Set `outputs` to `9x16` only. Mark the strongest frame with `"thumbnail": true`.
4. Shorter sentences can come only from the approved draft's own words. Rewording is new copy and needs a draft.
5. `npm run check`, then render.

## Batching a week

For "a week of posts", plan first and render second:

1. Make a table with day, platform, hook pattern, the one idea, the source (the approved draft or explainer) and the CTA.
2. Vary the hook pattern each day, and keep the brand and voice the same.
3. Write any new copy as Campaign Studio drafts (Autopilot can write a week) and wait for approval.
4. Write one script per post, `npm run check -- scripts/<prefix>-*.json`, then queue the renders (the Render queue takes up to 20 open jobs per client).

## Post copy for each video

Give the user, for each post:

- **Caption:** the first line repeats the hook, then 1–2 lines of value, then the CTA. LinkedIn can go longer; TikTok and Reels stay under 150 characters before "more".
- **Link:** the Campaign Studio tracked link with the right `utm_source` (`tiktok`, `instagram`, `youtube`, `linkedin`, `facebook`) and `utm_medium=video`. Use the link builder when the platform changes.
- **Hashtags:** 3–5 specific ones, no hashtag walls.
- **Thumbnail / cover:** the `-thumb.jpg` the render made. Pick the scene with `"thumbnail": true`.
- **Shorts title:** under 60 characters, with the keyword first.

Scheduling: an approved Campaign Studio asset can be scheduled there (Schedule / Mark published). Posting to a public account always needs the user's go-ahead for that post.
