# In-house video renderer

Turns a Campaign Studio video script, from an explainer to a mini-drama episode, into narrated, captioned MP4s, with **no paid services and no API keys**.

| Step | Tool | Cost |
|---|---|---|
| Voice | [Piper](https://github.com/rhasspy/piper) neural text-to-speech, running offline (voices *Lessac* and *Ryan*) | Free |
| Picture | Branded HTML scenes animated frame by frame in headless Chromium (Playwright) | Free |
| Encode | ffmpeg (H.264 video, AAC audio, `faststart` for the web) | Free |

Each script produces:
- `out/<name>-16x9.mp4` (1920×1080) for YouTube, LinkedIn and Facebook feed
- `out/<name>-9x16.mp4` (1080×1920) for Reels, TikTok and Shorts
- a thumbnail JPG for each format
- `out/<name>.srt` caption file for YouTube uploads (captions are also burned into the video)

## Run it

```bash
cd tools/video
npm install
npm run setup                                            # once: downloads the voices, installs piper-tts
npm run render -- scripts/legacy-path-explainer.json     # about 2–3 min for both formats
```

Requirements: Node 18+, Python 3.9+, and Chromium for Playwright (`npx playwright install chromium` if it isn't already installed, or point `CHROMIUM_PATH` at a Chromium you already have). Setup downloads about 600 MB of voices; `SKIP_CAST_VOICES=1 npm run setup` fetches only the two narrators.

## Write a new video

Start from a template and save it as `scripts/<name>.json` (lowercase, dashes):

| Template | For |
|---|---|
| `templates/explainer.json` | An explainer or social cut for **any brand**: shows every general scene kind once |
| `templates/mini-drama-episode.json` | One vertical **mini-drama episode**: dialogue lines, silent beats, a cliffhanger card |
| `scripts/legacy-path-explainer.json` | Legacy Path explainers (uses the Legacy Path scene kinds) |

Each scene has a `kind` and a `vo` (the line spoken over it). A scene lasts as long as its line, so timing needs no hand-tuning. Check a script before rendering:

```bash
npm run check -- scripts/<name>.json
```

### Scene kinds

| `kind` | Fields | Use for |
|---|---|---|
| `title` | `eyebrow`, `headline`, `sub` | Opening hook, section break |
| `points` | `eyebrow`, `headline`, `items[]` | 2–5 benefits; items land as they are said |
| `stat` | `eyebrow`, `value`, `label`, `note` | One number that matters |
| `steps` | `eyebrow`, `headline`, `steps[]` | How it works, 2–4 steps |
| `compare` | `eyebrow`, `left{label,items[]}`, `right{label,items[]}` | Before/after, myth/fact |
| `quote` | `quote`, `by` | Testimonial or a line worth repeating |
| `card` | `eyebrow`, `headline`, `sub` | Episode title card, cliffhanger card |
| `story` | `image`, `setting`, `headline`, `speaker`, `move` | Drama and narrative: full-frame art with a slow camera move |
| `endcard` | `headline`, `tagline`, `cta` | Close; shows the script's `disclaimer` if it has one |
| `family`, `screener`, `plan`, `guides` | see `scripts/legacy-path-explainer.json` | Legacy Path only |

Scene options that work on any kind:

- `voice`: who speaks this line (overrides the script's `voice`). In a drama, give each character one voice for the whole series.
- `vo: ""` with `hold: 1.5`: a silent beat, picture only.
- `hold`: extra seconds on screen after the line.
- `thumbnail: true`: use this scene for the thumbnail (default: the first scene).
- `captions: false`: no caption for this line.

`story` scenes: `image` is a `.png`, `.jpg` or `.webp` under `tools/video/assets/<series>/`. Without one, the scene shows a mood background in the brand colours. `move` is `in` (default), `out`, `left`, `right` or `still`. `speaker` puts the character's name above the caption.

### Brand

Leave out `brand` and the video is Legacy Path. For anything else:

```json
"brand": {
  "name": "Your brand",
  "logo": "assets/brand/logo.png",
  "mark": "none",
  "colors": { "primary": "#1F2A44", "primary2": "#2E3D61", "accent": "#D9822B", "accentSoft": "#F7E3CC",
              "background": "#F4F5F8", "ink": "#141A2A", "muted": "#5B6478", "line": "#D8DCE5" }
}
```

Without `logo`, the corner mark is the brand's first letter; `"mark": "none"` hides it. Script-wide options: `"progress": false` hides the progress bar; `"pacing": { "lead": 0.25, "tail": 0.35, "endHold": 2.5 }` tightens the gaps between lines for dialogue.

### Voices

All free, offline [Piper](https://github.com/rhasspy/piper) voices, downloaded by `npm run setup`:

| `voice` | Register | Good for |
|---|---|---|
| `en-us-lessac-medium` | lighter, US | Default narrator |
| `en-us-ryan-medium` | deeper, US | Narrator, male lead |
| `en-us-amy-low` | lighter, US | Character |
| `en-us-kathleen-low` | lighter, US | Character |
| `en-gb-alan-low` | deeper, British | Character |
| `en-gb-southern_english_female-low` | lighter, British | Character |
| `en-us-libritts-high#<0–903>` | 904 different speakers | A bigger cast. Deeper starting points: `#90`, `#135`, `#20`, `#105`. Lighter: `#285`, `#60`, `#195`, `#15`. Listen before casting. |

`"lengthScale"` above 1 slows the delivery, below 1 speeds it up (script-wide or per scene).

- **Copy:** narration and on-screen text must come from an **approved** Campaign Studio draft. The renderer produces video, not copy, so it adds nothing a reviewer hasn't seen.
- **Art in this repository is public.** Anything under `assets/` can be seen by anyone, so keep unreleased characters and story art out until the repository is private.

## Render in the cloud

Staff can queue a render from **Nguzo → Creator Studio → Render queue**; the workflow checks that queue every 30 minutes (see `queue.mjs`). When you add a script here, add its name to `KNOWN_SCRIPTS` in `src/modules/studio/renderQueue.js` too (a test checks they match).

Or push a script to a branch named `render/<anything>` and the **Creator Studio render** workflow renders it on a GitHub runner and files the results in the asset vault, with no computer of ours switched on. Add `"studioProjectId": "<project id>"` to the script to attach the files to a Creator Studio project. Setup and limits: [`docs/creator-studio-autonomy.md`](../../docs/creator-studio-autonomy.md).

## After rendering

If you rendered on your own machine:

1. Upload the MP4s and thumbnails in **Nguzo → Creator Studio → Asset vault → Upload files**.
2. Paste the hosted link as the project's **final cut**. It flows back to the campaign asset, so results can be tied to the video.
3. When posting, use the draft's tracked link (for example `utm_source=youtube&utm_medium=video`). Change the source with the Link builder if you post it somewhere else.

Look and feel live in `template.html`: the Legacy Path colors, Spectral and Public Sans fonts, the logo mark, and simple vector illustrations with no stock footage or licensing.
