# Framed (shootframed.com) — full product teardown

Research date: 2026-12-30. Sources: shootframed.com (home, `/app`, `/privacy`, `/terms`), the US App Store
listing + full review page + iTunes lookup API, localized App Store listings (IN/MY/BE/FR), and the app's own
marketing screenshots. Anything below marked **(verified)** is visible in a real screenshot or in first-party
copy; **(inferred)** is a reasoned reconstruction from Apple's feature copy, version notes and the privacy
policy's list of vendors.

Reference images are in `docs/reference/`:
- `framed-camera-scan.jpg` — the live scan screen (verified pixel-level UI)
- `framed-develop-tabs.jpg` — the Develop screen (verified pixel-level UI)
- `framed-contact-sheet.jpg` — the film contact-sheet aesthetic used in marketing/library

---

## 1. One-line positioning

> "What you see. What Framed sees." / "Point at anything. It finds the shot inside."
> App Store subtitle: **Camera Coach & Film Presets**. Store title: **Framed – Take Aesthetic Photos**.

Not a filter app. It is a **composition coach** that makes you move your phone *before* the shutter, then a
**film lab** that makes the resulting photo look like a scan.

Brand voice: short, confident, lowercase-ish, film-lab vocabulary ("Develop", "Looks", "Frames", "contact
sheet", "FRAMED 400"). Marketing palette is cream + black + amber, product UI is black + film yellow.

---

## 2. Business / store facts

| Fact | Value |
| --- | --- |
| Developer / seller | Aaron Langley, © Breakline Ventures, LLC (Florida law in ToS) |
| Contact | contact@shootframed.com, IG `@shootframed` |
| First release | 2 Apr 2026 |
| Current version | **2.0.1** (25 Nov 2026); 2.0.0 (10 Oct 2026) was a full rewrite of the capture engine + editor |
| Size | 81 MB |
| Min OS | iOS 15.1 (i.e. very broad device support — an important signal for Android minSdk) |
| Rating | 4.6★, 1,441 ratings (US), #81 top-free Photo & Video (was #29 at peak) |
| Claimed audience | "750,000+ photographers" on site / 250K earlier screenshots → fast growth, heavy short-form traffic |
| Accounts | **None.** No sign-in, no name, no email collected |
| Ads | None. No ad ID. No feed. |
| Monetisation | Free download + auto-renewing IAP. Price points seen live: weekly $3.99, monthly $4.99 / $6.99 / $8.99, annual $29.99 / $39.99 / $49.99; India ₹99–₹999; MY RM9.90–229.90; EU €2.99–59.99. **3-day free trial** on the yearly plan. Many simultaneous SKUs = paywall **A/B testing** in production. |
| Languages | English only on iOS (Play clone ecosystem has 19) |
| Bundle id | `com.frameapp.photo` |
| Waitlist | shootframed.com collects Android waitlist emails — they intend to ship Android. |

### Vendor stack (from the privacy policy — this is a tell)
- **Expo** for "app-update delivery" → the iOS app is a **React Native / Expo** app shipping JS over EAS Update.
- **Cloudflare** server → a thin API in front of the AI provider.
- **Google Gemini or OpenAI** → the scan frame (a *resized* camera frame) is uploaded and analysed server-side.
- **RevenueCat** → subscriptions, cross-platform entitlements.
- **Mixpanel** → product analytics keyed to a random install ID (scan, paywall, subscription events; device model, language, screen size, IP-derived city/country).
- No location permission; gyro/accelerometer used locally only for the level/tilt guidance.

Practical consequence for us: the original's "AI" is **not on-device** — it is one image → one VLM call → JSON
frame + guidance. That is cheap to replicate faithfully, and it also gives us a choice (see §8).

---

## 3. The core loop (this is the whole product)

```
Open → camera → [Scan ✦] or [draw your own frame] → live guidance ("Move your phone up")
   → shutter lights up when aligned → capture (full-res, optional RAW)
   → Develop: pick a Look → tweak (Adjust / Effects / Frames) → save / share
   → lands in a contact-sheet library, re-editable forever
```

Speed matters more than depth: the marketing promise is *one tap, one instruction, one shot*. The single most
copied thing should be **"one line of guidance at a time"**, never a HUD full of numbers.

---

## 4. Screen-by-screen

### 4.1 Camera / scan screen (verified — see `docs/reference/framed-camera-scan.jpg`)

Top to bottom, the real layout:

- **Top-left:** aspect chip `▭ 3:4 ⌄` with a `RAW` badge underneath. Tapping the chevron presumably opens ratio +
  format + (inferred) selfie-camera switching.
- **Top-right:** a circular glyph that looks like a scan/AI target with a small amber dot (the ✦ Scan button —
  the thing the site tells you to "tap"), then a `•••` overflow menu (inferred: flash/timer/pose guides/settings).
- **Top-centre:** live exposure readout `1/125 · ISO 400` in small mono caps — pro credibility, no clutter.
- **Viewfinder:** full-bleed preview with a faint rule-of-thirds grid. The **frame guide** is a rounded-corner
  rectangle in film yellow with a **dashed centre line** (the vertical/horizontal alignment datum), small corner
  ticks and a **centre crosshair / + marker**. It is drawn *inside* the viewfinder, smaller than the crop — it
  is a target to move the phone into, not a crop overlay.
- **Bottom-centre, above the shutter:** one line of guidance in yellow, e.g. **"Move your phone up"**.
- **Zoom row:** four pills `5x · 1x · 2x · 5x`, with the **suggested** focal length highlighted in filled yellow
  while the rest are dark grey — i.e. the scan also *prescribes the lens*.
- **Bottom-left:** library thumbnail with `1 FRAME` label under it.
- **Bottom-centre:** shutter; bottom-right controls (inferred: flip camera/flash).
- Ready state (from copy): "the shutter lights up when you're lined up."

States to build:
1. `idle` — plain viewfinder, ✦ visible.
2. `scanning` — spinner on the ✦, preview dimmed, 1 uploaded frame.
3. `guided` — frame guide + one instruction + suggested zoom; instruction updates live from local tracking.
4. `aligned` — frame turns solid/white-ish, haptic, shutter glows amber/yellow; capture allowed.
5. `lost` — subject leaves frame; "hold still / re-scan".
6. `error` — the real app showed *"Scan Error: Scanning isn't available in your region right now"* (Gemini
   regional availability). We must handle this gracefully and offer a fallback.

### 4.2 Frame modes (from App Store copy)
- **Auto frame:** one tap scans; returns framing, **zoom, exposure and angle**.
- **Your frame:** tap the viewfinder and **draw** a rectangle; Framed then guides you into *your* chosen framing.
- **Adjust either one:** drag to move, corner handles to resize, before shooting.
- **Live tracking:** the frame follows the subject as you move (inferred: on-device patch/optical-flow tracker,
  refreshed occasionally by the model) and the shutter lights when aligned.

### 4.3 Poses (new in 2.0.1)
"200+ poses, with a live guide right on the camera." Selfie camera added in the same release. Inferred UX: a pose
browser (thumbnails/illustrations, categories), tap a pose → translucent silhouette ghosted over the live preview
→ you line your subject up against it. The App Store subtitle on the sibling market leader is literally "pose
overlay camera", so the ghost-overlay interaction is table stakes.

### 4.4 Capture ("Shoot like a pro")
- RAW on Pro iPhones (ProRAW/DNG), manual shutter + ISO, flash control, exposure compensation.
- Ratios 3:4, 4:5, 1:1, 9:16 (marketing shots also imply 2:3-ish and selfie).
- Front/back camera, zoom presets (1x/2x/5x + suggested), tap-to-focus.
- Full-sensor capture: photos are saved at **full resolution** (a Pro entitlement on the old paywall copy).

### 4.5 Develop (verified — see `docs/reference/framed-develop-tabs.jpg`)

- Photo shown inside its **frame** on black, with the **amber dot-matrix date stamp** in the corner (`9 05 '26`).
- Tabs: **Looks · Adjust · Effects · Frames**, as a rounded segmented pill. Tabs with non-default settings show a
  small **yellow dot badge** — a genuinely good detail: you can see at a glance what you've touched.
- **Looks carousel:** large thumbnails rendered on the actual photo, currently selected one has a yellow rounded
  border + yellow uppercase label. Names are short and non-trademark (HONEY, SIENNA, ARCHIVE, CLEAN…), plus
  stock-flavoured ones from release notes: **N1600, P400, RELIC, MONO**, and **FRAMED 400** (contact sheet).
  Looks are "a starting point you can take apart and adjust".
- **Adjust** (copy): Light — exposure, contrast, highlights, shadows, whites, blacks, fade, temperature, tint.
  Color — **HSL mixer, color grading, curves, calibration**.
- **Effects:** grain, halation, glow, light leaks, scratches, dust, motion (blur), vignette.
- **Frames:** Plain, White, Paper, Black, **Negative** (35mm rebate: sprocket-edge look), **Specs** (prints lens
  and settings) + **date stamp** from the day of capture.
- Everything is non-destructive and stored per-photo in the library, re-editable "from the RAW".

### 4.6 Keep / library
- "Your Framed library keeps every edit" → re-open any shot and change it later.
- Import from Photos, save back to camera roll, share straight to Instagram (share sheet).
- Marketing renders the library as a **film contact sheet**: black sheet, amber `FRAMED 400` edge labels,
  frame numbers `▶ 12 13 14`, occasional red grease-pencil circle on a standout frame. This is a strong,
  ownable visual identity we should reproduce in the library grid/share cards.

### 4.7 Paywall & free tier (the most contested part of the product)
- Store reviews (Dec 2026) repeatedly describe a **hard paywall on first launch**, before any shooting: "the
  second you download the app it asks you to review the app and then shows you other reviews, then forces you to
  pay". Multiple 1★ reviews, and the developer's replies confirm subscriptions fund the AI cost.
- But the older localized copy (v1.2.0, still what FR store shows) says: *"Scanning and shooting are free and
  will stay free. Framed Pro unlocks unlimited scans, all looks and borders, and full-resolution saving."*
  → the intended model is: **free = limited scans + basic look/export at reduced resolution; Pro = unlimited
  scans, every look/frame, full-res export.** The hard-paywall/many-SKU behaviour looks like aggressive A/B
  testing layered on top.
- Trial: 3 days on the annual.

**Our opportunity:** the #1 complaint is "I couldn't try the magic". Whatever we build, the scan must be usable
free (a few per day) before any wall.

---

## 5. Design system (to reproduce 1:1 on Android)

| Token | Value (approximate, from screenshots) |
| --- | --- |
| UI background | near-black `#0A0A0A` |
| Accent / "film yellow" | `#F5E400` – `#FFE81A` |
| Amber date stamp | `#E9964E` dot-matrix, generous letter-spacing |
| Cream (marketing/contact sheet) | `#F3EDE2` |
| Paper white frame | `#FAF8F2` |
| Card / pill background | `#1C1C1E` – `#242426`, ~50% translucent over the camera |
| Type | geometric-ish grotesque (Inter/Söhne feel) for UI; a mono/micro-caps face for metadata (`1/125 · ISO 400`, `FRAMED 400`, frame numbers) |
| Shape | 16–20 px radii on pills/cards; 8–12 px on the frame guide; 1.5–2 px strokes |
| Motion | short, spring-less fades; guidance text swaps with a quick cross-fade; shutter ring pulse when ready |
| Haptics | on alignment, on capture, on slider detents |

Camera UI rules worth stealing: black chrome, yellow only for *meaning* (target, guidance, active state), all
secondary controls ≤ 40% opacity until touched, the photo is never covered by chrome.

---

## 6. What actually makes it feel premium (ranked)

1. **The frame is a promise.** A drawn rectangle + "move up" is a far stronger hook than a filter grid: it
   converts the app from *post-processing* to *taking*.
2. **One instruction at a time**, in plain language, in the accent colour.
3. **The scan prescribes the lens and exposure**, not just the crop.
4. **Shutter lights up** — a clear, physical-feeling success state.
5. **Develop after the fact.** Looks/effects are chosen on the real photo, so nothing is committed at capture.
6. **Frames + date stamp** make exports unmistakably "Framed" — free virality on Instagram.
7. **Naming**: Looks sound like film stocks without being film stocks; "Specs" frame is a nerd-flex.
8. **No account, no feed, no ads** — stated three times in the copy.

---

## 7. Platform reality check: iOS → Android parity matrix

| Feature | Android plan | Risk |
| --- | --- | --- |
| Live preview + ratios + zoom + tap-to-focus | CameraX `Preview` + `ImageCapture`, `PreviewView` with `FILL_CENTER` + custom crop for 3:4/4:5/1:1/9:16 | Low |
| Frame overlay, level, guidance HUD | Compose `Canvas` over preview + `SensorManager` rotation-vector level | Low |
| Tap-to-draw / move / resize frame | Compose pointer input | Low |
| Auto-frame scan | Either **cloud VLM** (same as iOS) or **on-device**: ML Kit Object Detection/Segmentation + saliency-ish edge/colour heuristics → rule-of-thirds target | Medium (quality vs iOS) |
| Live tracking | ML Kit tracking / OpenCV LK optical flow on a downscaled ImageAnalysis stream, or on-device template patch match | Medium |
| Manual ISO + shutter | `Camera2Interop` + `CaptureRequest` (device dependent) | Medium |
| RAW / DNG | `ImageCapture.OUTPUT_FORMAT_RAW` + `DngCreator`; **decoding/editing arbitrary DNGs in-app is hard on Android** — realistic answer: capture DNG, edit JPEG/UltraHDR, keep DNG as archive | **High** — flag to user |
| Front camera, flip, mirroring | CameraX `front` + mirror transform | Low |
| Poses (200+ overlays) | Static silhouette assets + Compose overlay; **content is the work**, not code | Medium (asset creation) |
| Looks / Adjust / Effects real-time | AGSL `RuntimeShader` (API 33+) with GPU fallback, or `react-native-skia`, or EGL fragment shaders; CPU bitmap pass for export | Medium |
| Curves, HSL, colour grading | Custom LUT/curve maths + shader | Medium |
| Frames (incl. Negative, Specs, date stamp) | Bitmap compositing + custom mono font | Low-Medium |
| Library w/ re-editable edits | Room DB + app-private files, JSON recipe per photo | Low |
| Save / share to Instagram | MediaStore insert + `FileProvider` `ACTION_SEND` | Low |
| Subscriptions | Play Billing + RevenueCat | Low |
| Analytics | Mixpanel/PostHog/Firebase, random install id | Low |
| No-account privacy posture | No login; no location; network permission only if cloud scan | Low |
| Min OS | minSdk 26 (Android 8) mirrors iOS 15.1's long tail; target 35/36 | Low |

**Android-only wins we could add without breaking parity:** volume-key shutter, Ultra HDR output, Material
You dynamic-dark chrome, per-app language, share-target (edit a photo straight from Google Photos), and a real
home-screen widget for the contact sheet.

**Sandbox constraint (important):** this environment has Node 22 but **no JDK, no Android SDK, and outbound
network limited to npm/PyPI/GitHub**. So I can write and *run* JS/TS/web, and I can produce a fully compiling
Kotlin project — but I cannot compile an APK or run Android instrumented tests here. Whatever we choose, the
verification loop has to fit that.

---

## 8. Three viable build strategies

**A. Expo / React Native (recommended for parity + speed).**
Same family of stack as the original (`expo-camera`, `expo-image-manipulator`, `react-native-skia` for the
darkroom, `expo-sensors` for level). One codebase also runs on iOS later, and I can serve an **Expo web build in
the sandbox as a live preview** so you can click through the real UI today. Builds via EAS/local Gradle on your
machine. Weak spot: deepest Camera2 low-level control (true manual shutter on exotic devices) is harder.

**B. Native Kotlin + Jetpack Compose + CameraX.** Best camera fidelity (Camera2Interop manual controls, RAW,
best-in-class ML Kit). I can write the whole project with unit tests for the pure logic (frame scoring,
guidance maths, colour pipeline), but you compile in Android Studio; no browser preview, slower iteration.

**C. PWA / installable web app.** Camera via `getUserMedia`, `OffscreenCanvas`/WebGL for the film pipeline,
instant preview and install-to-home-screen on your Android phone. Lose RAW, manual ISO/shutter, and some
background/integration polish. Great as a clickable prototype, not as the final Play Store app.

Hybrid that I'd actually ship: **A** as the app, plus the same React components in a web preview so you can feel
every screen before we touch a device.

---

## 9. What we should do differently (learned from their 1★ reviews)

1. **Let the magic be free.** 3 scans/day free, forever; Pro removes the cap.
2. **Offer a one-time "Lifetime" unlock** alongside the subscription (a third of their negative reviews are
   literally "I'd buy this once, not subscribe").
3. **Don't region-gate silently.** If cloud scanning fails, drop to on-device guidance with a clear message.
4. **Handle RAW honestly** on Android (capture DNG, edit JPEG; don't promise ProRAW-style editing we can't do).
5. **No fake review prompts on first launch.**

---

## 10. Open questions before I write code

See the questions asked in chat; summary of what I need from you:
stack (A/B/C), scan engine (cloud vs on-device vs hybrid), monetisation, branding/name, first-milestone scope,
and whether you can sideload builds on a real Android phone.

---

## 11. Decisions locked (2026-12-30)

Answers to §10, and what they mean for the build:

| Question | Decision |
| --- | --- |
| Stack | **Expo / React Native** — same family as the original (they ship JS over EAS Update), one codebase, and a browser preview so the UI can be reviewed before touching a device |
| Scan engine | **Hybrid** — on-device coach always works and is free; optional cloud VLM through `server/cloud-scan.js`, with silent fallback |
| Monetisation | **Freemium** — 3 free scans a day forever; Pro unlocks unlimited scans, every look/frame and full-size export. Billing mocked behind `src/lib/entitlements.ts` for now |
| Branding | **New name + same visual language** (black chrome, film yellow, cream contact sheet, amber dot-matrix). Shipped as **Cadre**; rename in `src/brand.ts` |
| First milestone | **MVP that already feels like the app**: camera + scan + guidance + draw-your-own-frame + shutter-ready + looks/frames/effects + re-editable contact sheet |
| Testing | Android Studio / emulator (with a camera configured) plus the in-repo headless smoke test |

What is explicitly *not* in this milestone: 200+ poses, RAW/DNG and manual ISO/shutter, HSL
mixers/curves/calibration, photo import, share sheet, real Play Billing.

---

## 12. The pose library, built (2026-12-30)

Framed's headline 2.0 feature is "200+ poses": studio photographs of models, grouped by mood, with
a live guide over the camera. Copying that literally would mean licensing or shooting hundreds of
photos — not something an indie Android build can do honestly, and not something that survives a
download budget. So Cadre solves the same problem with a rig.

**What we shipped**

| Axis | Values | Why |
| --- | --- | --- |
| Body archetype | 28 (`stand`, `hands-hips`, `lean-wall`, `contrapposto`, `jump`, `sit-step`, `lie-side`, `hug-knees`, `crouch-hero`, `back-view`, …) | the actually different shapes a human makes |
| Variant | 1–2 per archetype (arms crossed low/high, elbows in/out, foot up, full turn, tuck, chin on knee…) | changes the skeleton, not the copy |
| Side | left and mirrored right on the 20 asymmetric archetypes | which way the body faces matters against real light |
| Crop | full / three-quarter / half / close, as applicable | a close-up is a different instruction: step in, crop at the chest |
| **Total** | **334 distinct overlays** | 28 archetypes × 55 variants × sides × crops |

Each pose stores a 14-joint skeleton in normalised frame coordinates, a mood, two or three settings
it suits, a camera height, and four cues: the crop, two body instructions, the camera height. A
pose costs ~1 KB of TS and nothing at runtime, because it is drawn — `react-native-svg` — rather
than decoded.

**Deliberate differences from the original**

- Their poses are photographs of someone else's body; ours are skeletons. A skeleton is honest
  about what the app can actually check, and it does not lie about someone's proportions.
- Their live guide needs on-device pose estimation to compare your body to the photo. We have no
  ML dependency, so the overlay *is* the instruction: line your body up with the shape, and the
  crop/height/step cues do the rest. When a pose-detection pass lands (ML Kit, optional), the same
  rigs become the ground truth to compare against — no data changes needed.
- Free: the whole library, forever. Gating poses behind Pro is exactly the wall that produced their
  1★ reviews; only scans and exports are metered here.

**Verified**: `src/poses/poses.test.ts` (8 assertions over the whole library — count, unique ids and
names, cue lengths, that the head stays in frame, that every "right" pose is an exact mirror of its
"left" twin, that search ranks names above tags, that filters and mood counts agree), the 29-step
jsdom walk (browse → search → open a cue sheet → use in camera → step the guide → shoot), and a
rasterised contact strip of twelve rigs at `docs/reference/pose-rig-check.png`.
