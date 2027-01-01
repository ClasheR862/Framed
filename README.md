# Cadre — camera coach & film lab for Android

## Preview (no install)

**→ https://clasher862.github.io/Framed/**

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) builds the web app on every push to
`main` (typecheck → unit tests → `expo export` with the Pages sub-path via `app.config.js`) and
publishes it. One switch makes the URL live; everything else is already in place:

| Requirement | State |
| --- | --- |
| Repo may use Pages | ✔ public repo — free Pages |
| A Pages site exists | **missing** — Settings → Pages → Build and deployment → **Source: GitHub Actions** |

Until that switch is set, the workflow does not fail: the preflight job reports the requirement in
the run summary, the build still runs, and the finished site is uploaded as a `cadre-web` zip on the
run page — unzip it and open `index.html`, or hand the folder to any static host. `vercel.json` is
also committed if you'd rather host somewhere that needs no GitHub settings at all
(`npm ci` · `npx expo export --platform web --output-dir dist` · output `dist`).

The preview is the **web** build: the camera falls back to the built-in demo scene there (browsers
can't open a camera inside an iframe), so drag the viewfinder to aim it. The real camera, RAW
saving, haptics and media-library export only exist in the Android build.

An Android-first recreation of the **Framed** (shootframed.com) core loop, built from a
screen-by-screen teardown of the iOS app: point the camera, tap **✦**, it finds the shot,
walks you into it with one instruction at a time, then you develop the photo like film.

Research is in [`docs/framed-teardown.md`](docs/framed-teardown.md) (with three reference
screenshots in `docs/reference/`). This README describes what has actually been built.

| | |
| --- | --- |
| Stack | Expo SDK 58 / React Native 0.88 / TypeScript, no UI kit |
| Runs on | Android (primary), iOS, and the web (used for the preview + headless smoke test) |
| Engine | 100% on-device by default; optional cloud VLM scan |
| Tests | 56 unit tests over the vision, depth maths, camera permissions, film engine, pose library and persistence, plus a 37-step headless UI walk |
| Accounts | none. No ads, no feed, no location, no analytics wired |

### Performance (measured, not claimed)

The develop screen is a full pixel pipeline in JS, so it was worth measuring. On the same
photo and recipe, `node --import tsx` on the build machine:

| | before | after |
| --- | --- | --- |
| one slider tick | 308 ms | **112 ms** (2.7×) |
| frame-swatch thumbnails | 132 ms per tick | once per grade change |
| base64 of a 500 KB JPEG | 36 ms | **12 ms** (3×) |
| full-size pixel cache | unbounded (~17 MB/photo) | LRU, 3 full + 6 previews |

Sliders now render a 420px proxy within 60 ms and refine to 760px when you stop. Details,
including what was deliberately left alone, are in [`docs/audit-2026-12-30.md`](docs/audit-2026-12-30.md).

---

## What's in the app

**Onboarding** — brand, the three beats (find the frame → develop it like film → finish it),
straight into the camera. No account, no forced paywall.

**Camera**
- Live preview with the capture area masked to the chosen ratio (3:4, 4:5, 1:1, 9:16).
- **Scan ✦** analyses the scene and proposes a frame: position, size, suggested zoom and a
  one-word idea. On-device by default, cloud VLM if you configure an endpoint.
- The **frame guide** is drawn exactly like the original: rounded rect, corner ticks, dashed
  centre datum, crosshair, plus brackets around the tracked subject.
- **One instruction at a time**, in film yellow, with a direction arrow: *Move your phone up*,
  *Step back*, *Zoom 2x*, *Level it — rotate right*. The shutter ring turns yellow and the
  phone haptics fire when you're lined up.
- **Draw your own frame**: drag on the viewfinder to mark the shot; move it by dragging, resize
  it from the corner handles. The coach then walks you into *your* frame.
- Live tracking: analysis snapshots a few times a second, dead-reckoned between samples from the
  accelerometer, so the frame sticks to the subject instead of stuttering.
- Zoom pills (1x/2x/3x/5x) with the **suggested** one outlined; flash modes; front/back flip;
  rule-of-thirds grid; horizon level line; scan counter.
- **Demo scene**: when there's no usable camera (browser, emulator without a camera) a real
  photograph takes over and *dragging aims it*, so the whole coach loop can be exercised.
- **Pose library** (below): the pose you pick is drawn into the viewfinder as a translucent
  skeleton you line your body up against, with one cue at a time underneath.

**Pose library** — 334 overlays, searchable and saveable
- 28 body archetypes (hands on hips, leaning on a wall, mid-stride, jump, sitting on a step,
  lying on your side, hugging your knees…) × arm/leg variants × the side they face × the crop
  that suits them. Every combination is a distinct skeleton, not a different label on the same
  drawing, and the crops are real: a close-up magnifies the body around the head the way stepping
  in would.
- Search across names, moods (`editorial, street, playful, cinematic, gentle, athletic, candid`),
  settings (`wall, street, studio, beach, cafe, night, garden, stairs, rooftop, window, field, pool`)
  and aliases — "cafe", "night", "hands", "wall" all work. Mood chips carry live counts; the heart
  saves a pose to a `Saved` filter.
- Every pose carries 4 cues: the crop, two body instructions, and the camera height. In the
  viewfinder they arrive one at a time in a two-line bar that never covers the shape, with a
  `1/4 → 2/4` stepper you can also tap through in the sheet.
- Nothing is a bitmap: cards, the detail preview and the camera overlay all draw the same fourteen
  points through `react-native-svg`, so a pose costs no download and scales to any screen.
  `node --import tsx tools/render-poses.mjs` writes a contact strip of twelve rigs
  (`docs/reference/pose-rig-check.png`) if you want to eyeball the coordinates.

**Develop**
- Tabs `Looks · Adjust · Effects · Frames` with yellow dot badges on tabs that have been touched.
- **9 film looks**, each a full starting point (curve + colour matrix + effects): Clear, Honey,
  Sienna (free) · Archive, Relic, Mono, N1600, Coast, Paper (Pro).
- **Adjust**: exposure, contrast, highlights, shadows, whites, blacks, fade, temperature, tint,
  saturation.
- **Effects**: grain + grain size, halation, glow, vignette, light leak (+amber/coral/ice),
  scratches, dust.
- **Frames**: Plain, White, Paper, Black, **Negative** (35mm rebate with sprockets and edge print),
  **Specs** (prints the settings strip), plus the **amber dot-matrix date stamp**.
- Hold the photo to compare with the original; every edit is saved per photo, so any frame can be
  re-opened and changed later.

**Library** — the contact sheet: black sheet, numbered frames (`▶ 01`), look label, favourite and
delete; tap to re-develop.

**Settings / Pro** — scan engine (on-device / cloud + endpoint + key), grid, level, haptics,
privacy statement, Pro sheet with a 3-day trial, monthly and yearly plans.

Free tier: **3 scans a day, forever**. Pro: unlimited scans, all looks and frames, full-size export.

---

## Look at it

The film engine renders offline too — these are real outputs of `src/develop/engine.ts`
(regenerate with `node --import tsx tools/render-samples.mjs`):

| | |
| --- | --- |
| ![Honey look, white frame, date stamp](docs/reference/sample-honey-white.png) | ![Relic look, negative frame](docs/reference/sample-relic-negative.png) |
| Honey · white frame · amber stamp | Relic · negative frame with 35mm rebate |
| ![Mono look, specs frame](docs/reference/sample-mono-specs.png) | ![Framed camera screen for reference](docs/reference/framed-camera-scan.jpg) |
| Mono · specs frame | the original, for reference |

---

## Run it

```bash
npm install

npm test               # 56 unit tests: guidance, depth/optics, camera permissions, framing, analysis, engine, quota, poses
npm run typecheck      # tsc --noEmit, strict

npm run web            # dev server in the browser (camera or demo scene)
npm run export:web     # static build into dist/
node smoke.mjs         # headless walk of the whole flow against dist/ (jsdom)
node --import tsx tools/render-poses.mjs   # skeleton contact strip → docs/reference/
```

### On an Android phone or emulator

You need JDK 17 and Android SDK 35 (Android Studio). This repo is a managed Expo project, so
there is no `android/` folder checked in — generate and build it locally:

```bash
npx expo run:android          # builds + installs the debug app on the running device/emulator
# or
npx expo start                # dev client / Expo Go where supported
npx eas build -p android      # cloud build when you're ready for an AAB
```

For the emulator, give it a camera or the app will fall back to the demo scene by itself
(*Android Studio → AVD → Edit → Advanced → Camera: emulated/webcam*).

---

## Architecture

```
src/
  brand.ts                 name, voice, free-scan allowance — the only place to rename the app
  theme/                   tokens (black chrome, film yellow, cream, amber) + fonts
  vision/
    analysis.ts            on-device saliency: edge energy + chroma + centre bias, sky penalty
    framing.ts             composition engine: rule-of-thirds anchors, headroom, fill, aspect
    guidance.ts            the coach: one instruction at a time, tolerance, progress, tracking
    tracker.ts             EMA subject tracking + accelerometer dead reckoning
    cloud.ts               optional VLM scan client with region/quota/network error mapping
  develop/
    looks.ts               9 looks as data: curve id, light defaults, matrix, effects, swatch
    engine.ts              the darkroom: LUTs, bloom, grain, leaks, scratches, frames, stamp
    dotfont.ts             hand-drawn 5x7 dot-matrix face (no font file, no licensing)
    io.ts                  base64 + jpeg decode/encode, identical on device and web
  camera/
    CameraStage.tsx        expo-camera wrapper + demo-scene fallback, snapshot/capture API
    Viewfinder.tsx         grid, frame guide, subject brackets, level line, crop marks
    useLevel.ts            roll angle from the accelerometer
  screens/                 Onboarding, Camera, Develop, Library, Settings
  state/store.tsx          photos, recipes, settings, quota, Pro; persisted to app storage
  lib/                     storage, export, entitlements (billing boundary), quota
server/cloud-scan.js       dependency-free Gemini/OpenAI proxy implementing the scan contract
smoke.mjs                  headless jsdom walk: onboarding → scan → poses → shoot → develop → library

docs/audit-2026-12-30.md   deep audit: every bug found, measured, fixed, or consciously left
```

Two deliberate choices:

1. **The film engine is plain arithmetic over RGBA bytes.** No GPU shaders, no native modules.
   That means the exact same code produces the exact same photo on Android, in a browser, and in
   a Node test — and `npm test` can assert on real pixels.
2. **Rendering is progressive.** The preview develops a ~760 px proxy (~50-120 ms), the export
   develops a resized copy up to 3200 px. The original file is never mutated.

---

## Parity with Framed (iOS 2.0.1)

| Framed feature | Cadre status |
| --- | --- |
| Auto frame (scan): framing + zoom + exposure + angle | ✅ on-device (subject, frame, zoom, level); cloud option gives a richer read |
| Draw your own frame, then get guided into it | ✅ |
| Live tracking + shutter lights when aligned | ✅ analysis snapshots + accelerometer dead reckoning |
| One-line guidance ("Move your phone up") | ✅ |
| Ratios 3:4 / 4:5 / 1:1 / 9:16 | ✅ |
| Front camera, flash, zoom presets | ✅ |
| Manual ISO / shutter / exposure compensation, RAW | ❌ needs Camera2Interop + DNG (next milestone; see below) |
| 200+ poses with live overlay | ❌ not in this milestone |
| Film looks, light, colour, effects | ✅ light + effects + 9 looks; **HSL mixers, curves editor and calibration are not built yet** |
| Frames: Plain/White/Paper/Black/Negative/Specs | ✅ all six |
| Amber date stamp | ✅ |
| Re-editable library, import, save, share | ✅ library + save to gallery; **import from Photos and share sheet are next** |
| Subscriptions | ⛔️ mocked behind `src/lib/entitlements.ts` (no Play Billing yet) |
| No account, no ads, no location | ✅ |

### Deliberate differences (from their 1★ reviews)

- Free scans are plentiful and never region-locked; if the cloud engine fails the on-device
  coach takes over silently instead of showing "Scanning isn't available in your region".
- A visible "Reset" and no fake review prompts.
- Subscription **and** a lifetime option is the intended pricing shape; the paywall is honest
  about the demo build.

---

## Next milestones

1. **Billing**: `react-native-iap` or RevenueCat behind `entitlements.ts`, Play Console products
   `cadre_pro_monthly` / `cadre_pro_yearly` / `cadre_pro_lifetime`.
2. **Camera depth**: CameraX via a config plugin or `expo-camera`'s Camera2 interop for manual
   ISO/shutter, DNG capture, true tap-to-focus and pinch-to-zoom on the preview.
3. **Poses**: pose browser + ghosted overlay on the live preview (content work, not code work).
4. **Colour**: HSL mixer, RGB/curve editor, calibration; move the engine to AGSL `RuntimeShader`
   for 60 fps on the preview at full resolution.
5. **Import & share**: photo picker, Android share sheet targets (Google Photos → Cadre),
   Instagram share.
6. **Analytics**: PostHog/Mixpanel with a random install id, mirroring the events in the teardown.

---

## Naming

The app is called **Cadre** and uses its own copy, look names and icon. It deliberately shares
*visual language* with Framed (black chrome, film yellow, cream contact sheets, amber dot-matrix
stamps) but not its name, brand or assets — a clone published under the original's name would be
trademark infringement. Rename in one place: `src/brand.ts`.
