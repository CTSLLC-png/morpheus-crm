---
name: creator-studio-render
description: Render, queue, file and deliver Morpheus Creator Studio videos. Covers checking a script, rendering locally, the render/** branch and the in-app Render queue on GitHub runners, the asset vault, attaching the final cut to a project and Campaign Studio asset, handing off posts, and fixing failed renders. Use whenever a script is ready to become video, or a render, upload, queue job or vault entry needs work.
---

# Render and publish

The script is written (see `creator-studio-explainer`, `-social-cuts` or `-mini-drama`). This skill turns it into filed, postable video. All paths are relative to `tools/video/`.

## 1. Check

```bash
npm run check -- scripts/<name>.json
```

Fix everything it lists. Then confirm with the user:
- the copy comes from an approved Campaign Studio draft (or this is an internal test);
- `studioProjectId` is set if the files belong to a Creator Studio project;
- the name is in `KNOWN_SCRIPTS` in `src/modules/studio/renderQueue.js` if it will be queued from the app.

## 2. Choose where to render

| Route | When | How |
|---|---|---|
| **Local / this session** | Drafts, a quick look, iterating on timing | `npm install && npm run setup` once, then `npm run render -- scripts/<name>.json`. Output goes to `out/`. Where Chromium is preinstalled, prefix `CHROMIUM_PATH=/opt/pw-browsers/chromium`. |
| **render/** branch** | Final renders from a session or a computer, filed automatically | Commit the script on a branch named `render/<topic>` and push. The **Creator Studio render** workflow renders every script that differs from `main` and files the results in the vault. |
| **Render queue** (in the app) | Staff with no git: the script is already on `main` | Nguzo → Creator Studio → Render queue → pick the script and project → **Queue render**. It is checked every 30 min, or start it now with Actions → Creator Studio render → Run workflow with no script name. |
| **Run workflow by name** | Re-render one script on `main` | Actions → Creator Studio render → Run workflow → script `<name>.json`. |

Filing needs the `STUDIO_AGENT_KEY` secret in both Supabase and GitHub (`docs/creator-studio-autonomy.md`). Never ask for the key in chat, and never write it to a file.

Times: about 30 s of render per 20 s of 9:16 video in a session; GitHub runners are slower. A 60 s explainer in two formats takes 3–6 min.

## 3. Look before you deliver

Render a short check first when timing or art is new: copy the script with 2–3 scenes and one output. Then pull frames to look at:

```bash
FF=$(node -e "import('ffmpeg-static').then(m=>console.log(m.default))")
$FF -y -loglevel error -ss 3 -i out/<name>-9x16.mp4 -frames:v 1 frame.jpg
```

Check that the text fits with no overflow, that captions don't cover faces or key text, that list items land as they are spoken, that the brand colours are right, that the thumbnail is the intended frame, and that the length matches the platform.

## 4. Outputs

| File | Use |
|---|---|
| `out/<name>-9x16.mp4` | Reels, TikTok, Shorts |
| `out/<name>-16x9.mp4` | YouTube, LinkedIn, Facebook, website |
| `out/<name>-<format>-thumb.jpg` | Cover image / thumbnail |
| `out/<name>.srt` | Caption upload (YouTube, LinkedIn) |

The vault takes files up to 50 MB. A 60 s 1080p render is well under that.

## 5. File and link

- **Automatic** (branch, queue, workflow): files land in the `studio-assets` bucket under `renders/<script>/<run>/`, are listed in **Asset vault** tagged `render`, and are attached to the project when `studioProjectId` or the queued project is set.
- **By hand** (local render): Nguzo → Creator Studio → Asset vault → Upload files.
- **Final cut:** on the project, paste the hosted link as **Final cut / delivered media link**. It is copied onto the Campaign Studio asset, so results can be traced back to the video. Move the project's stage to `final-cut`, then to `delivered` once posted.

## 6. Hand off the post

Give the user the file, the caption, the tracked link and the thumbnail (see `creator-studio-social-cuts`). Approved assets are scheduled in Campaign Studio. Publishing to a public account needs the user's go-ahead for that post.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Missing voices/<v>.onnx` | `npm run setup` (or `SKIP_CAST_VOICES=1 npm run setup` for the two narrators only) |
| `Executable doesn't exist … chromium` | `npx playwright install chromium`, or set `CHROMIUM_PATH` |
| `Script problems:` | Fix each line; `npm run check` shows the same list |
| `Could not load file://…` | The image path is wrong or the file isn't committed. Use `assets/<series>/<file>` |
| Text overflows the frame | Shorter headline (under 6 words in 9:16), or fewer `items` |
| Captions out of sync | Very long `vo` lines. Split the scene in two |
| Queue job **Failed**: "No script named …" | The script isn't on `main` yet. Merge it, then queue again |
| Queue does nothing | `STUDIO_AGENT_KEY` is not set, or `sql/0022` hasn't been applied in Supabase |
| `over the vault's 50 MB` | Render fewer outputs per file, or shorten. Don't raise the bucket limit without the user |
| Workflow fails at "File results" | Key missing or rotated in one of the two places. Re-enter it in both |
