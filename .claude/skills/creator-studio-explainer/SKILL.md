---
name: creator-studio-explainer
description: Write and build an explainer video in Morpheus Creator Studio, for any brand or tenant. Covers the brief, the 5-beat explainer structure, writing narration that fits the renderer's scene kinds, brand theming, and turning it into tools/video/scripts/<name>.json ready to render. Use for product or offer explainers, how-it-works videos, onboarding, training and "what is X" videos.
---

# Explainer videos

An explainer makes one idea clear in 30–90 seconds. Read the `creator-studio` skill first for the house rules (approved copy, cost, public repo).

## 1. Brief: five questions before writing

Ask only for what you can't find in the Campaign Studio draft or the project brief:

1. **Who** is watching, and what do they already believe?
2. **One idea**: the single thing they should understand. If there are two, make two videos.
3. **One action**: the CTA, with its tracked link (Campaign Studio's link builder adds the UTM tags).
4. **Brand**: name, logo, colours. Legacy Path needs nothing; any other brand needs a `brand` block.
5. **Where it runs**: this sets length and format (see table).

| Runs on | Length | Outputs |
|---|---|---|
| Website, YouTube, LinkedIn | 60–90 s | 16:9 first, 9:16 too |
| Reels, TikTok, Shorts | 20–45 s | 9:16 only. Use `creator-studio-social-cuts` for the hook rules |
| Sales follow-up, onboarding | 60–120 s | 16:9 |

## 2. Structure: five beats

| Beat | Share | Scene kinds | Job |
|---|---|---|---|
| **Hook** | first 3 s | `title`, `stat`, `quote` | Name the viewer's problem or a surprising number. No logo intro. |
| **Problem** | ~15% | `title`, `compare` (before side) | Make the cost of the problem concrete. |
| **Answer** | ~20% | `title`, `points` | Introduce the product or idea as the answer. |
| **How it works** | ~40% | `steps`, `points`, `compare` | 2–4 steps or proof points. One scene per idea. |
| **Action** | ~15% | `endcard` | One CTA, said aloud and shown. Add the disclaimer if the subject needs one. |

## 3. Writing narration that renders well

- **Pace:** Piper speaks about 185 words a minute. With the pauses between scenes, run time ≈ words ÷ 3 + 1.2 s per scene + 2 s, so a 60 s explainer holds about 140 words across 7–8 scenes. Count before rendering. Measured on `templates/explainer.json`: 84 words, 7 scenes, 37 s.
- **One scene, one thought, 1–2 sentences.** The scene lasts as long as its line, so a long line makes a static screen.
- **On-screen text is not the narration.** The headline is the 3–6 word idea, and the `vo` says it in a full sentence. Captions already show the spoken words.
- **List scenes:** keep `items` and `steps` at 2–5 entries of under 7 words, in the same order the `vo` says them, because they appear as they are spoken.
- **Write for the ear.** Spell out numbers that read badly ("five dollars", not "$5") in `vo`; the screen can show "$5". Avoid abbreviations Piper can't say.
- **Plain claims only.** No guarantees, no invented statistics. A `stat` needs a source the user can point to.

## 4. Build the script

1. Copy `tools/video/templates/explainer.json` to `tools/video/scripts/<name>.json` (lowercase, dashes; this name is what the Render queue uses).
2. Set `title`, `campaignAsset` (the Campaign Studio asset title), `brand`, `voice`, `outputs` and `disclaimer`.
3. Replace the scenes with your beats, using the scene kinds in `tools/video/README.md`.
4. If the video belongs to a Creator Studio project, add `"studioProjectId": "<project uuid>"`.
5. Add the name to `KNOWN_SCRIPTS` in `src/modules/studio/renderQueue.js` (a test checks they match the folder).
6. Run `npm run check -- scripts/<name>.json` in `tools/video` and fix everything it lists.

Brand colours: `primary` is headlines and dark panels, `accent` is the highlights, buttons and step numbers, `background` is the page. Keep text on `background` dark enough to read on a phone. A logo goes under `tools/video/assets/brand/`; it is public once committed.

## 5. Review before rendering

Show the user a table of scenes (kind, on-screen text, narration, estimated seconds) and the total. Change it there, which is cheaper than re-rendering. Then render with `creator-studio-render`.

## Variations from one script

An approved explainer can give you more pieces with no new copy:

- A 9:16 **social cut**: the hook scene, the strongest `points` or `stat`, and the endcard (see `creator-studio-social-cuts`).
- A **voice A/B test**: the same script with `en-us-lessac-medium` and with `en-us-ryan-medium`, compared on retention.
- A **per-tenant version**: the same scenes with another tenant's `brand` block. Their copy approval still applies.
