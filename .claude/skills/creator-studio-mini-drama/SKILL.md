---
name: creator-studio-mini-drama
description: Develop and produce a vertical mini-drama series (micro-drama, web series, serialized story shorts) with Morpheus Creator Studio. Covers the series bible, character canon and voice casting, the episode formula with cliffhangers, writing dialogue scripts, art and consistency, rendering episodes in-house as narrated motion-comic video, and running a release schedule. Use for "start a series", "write episode N", "mini drama", "web series", characters, season planning and episode backlogs.
---

# Mini-drama series

Short serialized stories: 30–90 s vertical episodes, each ending on a hook that brings the viewer back. House rules are in `creator-studio`, rendering in `creator-studio-render`.

**What in-house episodes look like:** full-frame story art (or mood backgrounds) with slow camera moves, a distinct free voice per character, speaker-tagged captions, silent beats, title and cliffhanger cards. It looks like a motion comic or an audio drama with pictures, and it costs nothing. Animated characters and lip-sync need a paid generator, so they follow the cost rule: estimate, user approval, per episode.

## 1. Series bible first

Nothing is written until a bible exists. Create `series/<slug>/SERIES_BIBLE.md` from `bible-template.md` in this skill's folder. The bible fixes:

- **Premise and promise:** one sentence for the story, one for what each episode gives the viewer.
- **Audience and register:** who it is for, and the tone in one comparison ("a slow-burn family drama, not a soap").
- **Lanes:** if the series has more than one audience, keep it to one lane per episode.
- **Cast canon:** for each character, a fixed description (age, look, the clothes they always wear, one object or habit), their want, their wound, how they talk, and their **voice**.
- **World:** 2–4 recurring locations, each with a fixed description and a `setting` line ("Grandma's porch · Late").
- **Never list:** what the series never shows or says.

An existing series keeps its own bible and wins over this skill on anything they both cover. `still-here/` is an example, with its own safeguarding rules for a child audience and its own AgentOpus pipeline.

**Public repository:** a bible committed here is readable by anyone. Ask the user before committing an unreleased story. They may want it kept outside the repository until launch.

## 2. Casting voices

One voice per character for the whole series. Record it in the bible and never change it mid-series.

| Voice | Register |
|---|---|
| `en-us-ryan-medium`, `en-gb-alan-low` | deeper |
| `en-us-lessac-medium`, `en-us-amy-low`, `en-us-kathleen-low`, `en-gb-southern_english_female-low` | lighter |
| `en-us-libritts-high#<n>` | 904 speakers. Try `#90`, `#135`, `#20`, `#105` (deeper) and `#285`, `#60`, `#195`, `#15` (lighter) |

To cast, render a one-line audition per candidate: a script with one `story` scene per voice, the same line each time. The user listens and picks. Keep the narrator voice, if there is one, apart from every character's voice. Per-line `lengthScale` (0.9 faster, 1.1 slower) gives a character a pace of their own.

## 3. The episode formula

| Beat | Time | Scene kinds |
|---|---|---|
| **Cold open**: drop into a moment of tension, no recap, no logo | 0–5 s | `story` (often a silent beat, then a line) |
| **Situation**: who wants what, right now | 5–20 s | `story` dialogue |
| **Turn**: a reveal, refusal or choice that changes it | middle | `story`, sometimes a `headline` beat ("He holds up a key.") |
| **Escalation**: the cost of the turn | to ~80% | `story` dialogue |
| **Cliffhanger**: an open question, cut before the answer | last 3–5 s | `card` with the question and "Episode N+1" |

Season shape: 8–12 episodes; a midpoint reveal at about episode 5; a finale that answers the season question and opens the next one. Keep a running list of open loops in `series/<slug>/episodes/queue.json`, and close each one within three episodes.

## 4. Writing dialogue that works

- **One line per `story` scene.** Each line has a `speaker` and that character's `voice`. Alternate speakers, using the same `setting`, and alternate `move` (`left` and `right`) to suggest a shot and reverse shot.
- **Short lines:** 4–15 words. Long speeches go flat in synthetic voices.
- **Subtext over statements.** Characters avoid saying what they feel. A silent beat (`"vo": ""`, `"hold": 1.2`) after a hard line does more than another line.
- **Action lines** go on screen, not into a voice: a `story` scene with `headline` ("She doesn't open it.") and a silent beat.
- **Write for the ear.** Avoid names that sound alike, and spell out what Piper might misread.
- Set `"pacing": { "lead": 0.25, "tail": 0.35 }` so dialogue doesn't drag. Set `"progress": false` and `"mark": "none"` for a clean frame.

## 5. Art and consistency

Each layer locks more:

1. **Written canon:** the same setting lines and character descriptions in every episode. Free.
2. **Vault art:** character, location and key-object images in Creator Studio's asset vault (kinds `character` and `location`), reused in every episode. Art used in a render is copied to `tools/video/assets/<series>/` and referenced as `"image": "assets/<series>/<file>.jpg"`. Committed art is public.
3. **Mood backgrounds:** with no art, `story` scenes use the brand colours with the setting line. Give each location its own palette by making the series `brand.colors` match its main location.
4. **Paid generation** of new art or animation: estimate the cost per episode, get the user's approval, generate once, then reuse those assets through layer 2. Make the first spend buy reusable character and location art rather than a one-off clip.

Art direction: one style for the whole series, in the bible. Use the same framing for the same location (wide for establishing, close for emotion). Vertical art is 1080×1920; keep faces in the upper two-thirds, because captions sit low.

## 6. Building an episode

1. Copy `tools/video/templates/mini-drama-episode.json` to `tools/video/scripts/<series>-e<NN>.json`.
2. Set `title` ("<Series>: <Episode title>"), the series `brand` (name, colours, `"mark": "none"`), `outputs` `9x16`, and `pacing`.
3. Write the scenes from the beat sheet, each `story` scene with `setting`, `speaker`, `voice`, `move` and, if there is art, `image`. Mark the most intriguing frame with `"thumbnail": true`.
4. `npm run check -- scripts/<series>-e<NN>.json`, then render with `creator-studio-render`.
5. Show the user the beat sheet first: scene, speaker, line, estimated seconds. Run time ≈ words ÷ 3 + 0.6 s per scene + every `hold` + `endHold`. The template is 31 words, 7 scenes, 21 s.

## 7. Release rhythm

- Choose a cadence the user can keep: three a week beats daily-then-nothing. Build up 3–5 finished episodes before launch.
- Each episode's post copy restates the open question and says "Part N". Pin episode 1, and use playlists or series names on platforms that have them.
- Track the queue in `series/<slug>/episodes/queue.json` (episode, slug, title, status: `idea` → `scripted` → `approved` → `rendered` → `scheduled` → `published`, plus the Creator Studio project id).
- Episode copy goes through approval like any other copy. Scheduling a public post needs the user's go-ahead.
