# Video analysis — reference footage

## Files actually inspected

| ID | File | Duration | Resolution | Size |
|----|------|----------|-----------|------|
| A | `Bildschirmaufnahme 2026-12-05 160140.mp4` | 9.50 s | 658 × 416 | 1.4 MB |
| B | `Bildschirmaufnahme 2026-12-05 160208.mp4` | 5.83 s | 902 × 690 | 1.2 MB |

The mission text names `20261205-1503-31.4147918.mp4` and `20261205-1506-39.6838554.mp4`. No files with
those names exist on this machine. The two files above are the ones attached to the request and are analysed here.
Two more recordings sit in the same folder (`…160402.mp4`, `…160655.mp4`); they were **not** attached and were **not** inspected.
The "mint/isometric design reference image" was not attached and was not found, so it is not analysed.

### Method
FFmpeg is not installed. Frames were decoded with the browser's own H.264 decoder: a local page loaded each file into a
`<video>` element, seeked to exact timestamps, drew each frame to a `<canvas>` and saved PNGs
(`Art/Reference/video-frames/`). Outputs:

- `sheet_a.png`: contact sheet, clip A, every 0.5 s (19 frames)
- `sheet_b.png`: contact sheet, clip B, every 0.5 s (12 frames)
- `a_*.png`, `b_*.png`: full-resolution frames every 1 s
- `zoom_b_character.png`: 2× crop of the player at six timestamps
- `zoom_a_mobile.png`: 2× crop of the NPC dialogue UI

Motion was measured as the mean absolute RGB difference between frames 0.2 s apart (whole frame, and a 140×200 px box around the player).

FFmpeg 9.1 was installed afterwards and used to confirm the stream metadata and to build two more strips:
`b_character_10fps_strip.png` (player crop, 10 fps, all 58 frames) and `a_4fps_ffmpeg_sheet.png`.

| ID | Video | Frames | Audio | Loudness |
|----|-------|--------|-------|----------|
| A | H.264, 30 fps CFR | 285 | AAC 48 kHz stereo | mean −25.2 dB, peak −9.6 dB |
| B | H.264, 30 fps CFR | 175 | AAC 48 kHz stereo | mean −24.8 dB, peak −9.7 dB |

---

## Clip A — another entrant's game, NPC dialogue → profile (screen recording of a livestream)

Clip A is a capture of a stream window. The URL bar reads `localhost:5173/…/breezedeploy`, which is a **Vite dev server**.
The reference game therefore **runs natively in the browser (WebGL)**. It is not Unreal and not Pixel Streaming.

| Time | What is on screen |
|------|-------------------|
| 0.00–0.75 s | Desktop-width view. Player character in third person, **right arm raised (wave/greet pose)**, facing a grey/blue industrial building (breezedeploy) with a rocket-like top. Right: a classical stone building with columns (Vestige style), low-poly round trees and cone pines, orange traffic cones, grey rock debris, light-grey road/sidewalk, green grass. Lower-left caption in a chunky pixel/bitmap font: **"BREEZEDEPLOY / DEVELOPER TOOLS"**. Cream dialogue box at the bottom with a typewriter-style reveal ("DEPLO…"). |
| 1.00–3.75 s | The browser is resized to a **phone-width portrait viewport**. Dialogue panel: blue tab label "BREEZEDEPLOY", text "DEPLOY A WEB APP FROM A CHAT COMMAND. WANT TO SEE WHAT I'M BUILDING?", three options **SHOW ME YOUR WORK / ► UPVOTE! / BYE**. The highlighted option has a ► caret and a pale-green row. The selection moves between options (1.8–3.5 s). |
| 4.00–4.75 s | Phone layout of the **profile sheet**: hero image of the building on a teal background, serif headline "Deploy a web app from a chat command.", square blue **"B"** avatar tile, name "breezedeploy", tags "DEVELOPER TOOLS" and "SAMPLE PROFILE", **"21 NET VOTES · 3 TILES HIGH"** with a green progress bar, UPVOTE / DOWNVOTE buttons, green "DEPLOY AN APP ↗" CTA. |
| 5.00–8.75 s | Desktop profile modal. Breadcrumb **WORLD MAP > BREEZEDEPLOY**, "COPY PROFILE LINK", ✕. Two-column hero: serif headline on cream at left; on the right an isometric render of the building on a mint/teal panel captioned "BREEZEDEPLOY'S BUILDING". Below it: vote bar (↑ UPVOTE · 21 net votes · 3 tiles high · "9 more votes add a floor. One vote each, and you can change yours." · ↓ DOWNVOTE), tabs **STORY / FEATURED WORK / UPDATES / GUESTBOOK**, an "AT A GLANCE" card (Problem, Audience, Price, Location), and a hint "Q/E to switch tabs". |
| 9.00–9.50 s | Cut to the stream's own world, not the entrant's game: a theatre stage with red curtains and "JUDGE 1 / JUDGE 2" chairs. A host avatar in a **cream knitted beanie with a pompom and a camo top**. A grid of participant webcams above. Voice-chat chips ("Listening · Mic off", "Moderator", "World muted"). |

### Character (clip A, 0–0.75 s)
- Chibi proportions: the head is about 40% of total height, roughly 1 : 1.5 head-to-body.
- Black hair modelled as one rounded "helmet" volume that covers the back of the head.
- Pale peach skin. Hands are simple rounded mitts with no fingers.
- Cream/white hoodie with a thick rolled hood collar. Mid-blue jeans and dark-brown shoes.
- Small **green box-shaped shoulder bag** at the hip.
- Pose: one arm raised above the head (wave). Joints read as soft bends, not hard rigid pieces.

### UI language (clip A)
- Cream paper panels (#F7F3E8-ish), dark ink outlines (2 px), small drop shadows.
- Two type families: a **pixel/bitmap font** for game labels and dialogue, and a **high-contrast serif** for profile headlines.
- Accents: teal/mint panels, a bright green action button, a mid-blue avatar tile.

---

## Clip B — the player on a wooden rope bridge (walkable world, idle)

| Time | Observation |
|------|-------------|
| 0.0–5.8 s | Third-person camera **behind and above** the player (about 15–20° pitch down, with the player in the lower-middle third). The player stands at the near end of a long **wooden plank bridge**: chunky square posts with octagonal caps, sagging rope handrails, planks with visible gaps and soft cast shadows. |
| whole clip | Environment: **flat mint/turquoise water** stretching to a soft foggy horizon. A thin strip of grass coastline on the right with tiny yellow lamp bollards and a **blue two-arm signpost**. A lamp post and a small pale figure on the left. A tall dark post floats on the horizon. The sky is a pale mint-to-white gradient with large faceted pale "cloud" slabs in the top-right. |
| HUD | Top right: user chip (blue "J" avatar + "JUDE ▾"), a ☀ day/night toggle, a ☰ menu. Right edge, a vertical stack of rounded square buttons: 🔇 mute, 👕 outfit, 💬 chat, ☺ emote, 📍 location, 🗺 map. A small speech-bubble marker floats above a distant NPC at left (x≈105, y≈220). |
| Motion | Whole-frame difference stays below 2 (out of 765) for most of the clip, so the camera does not move. In the player box, difference peaks of about 3–4 recur at about **1.0 s intervals** (0.2, 1.0, 2.0, 3.0, 4.0 s): a slow **idle breathing/bob loop of about 1 s**. A larger change at 4.6–5.0 s (4.5–7) is the mouse cursor moving plus a small idle shift. The player does **not walk** in this clip, so walk-cycle timing cannot be measured from this footage. |

### Character from behind (zoom, 0–5.4 s)
- Hair is a black sphere-like cap. The ears are barely visible.
- Hoodie: a wide, boxy torso. The hood rests on the shoulders as a rounded roll. Sleeves are straight tubes ending in skin-tone mitt hands.
- Jeans are a short, wide block. Brown shoes are flat ovals and read clearly as soft feet on the planks.
- A green shoulder-bag strap and box sit at the left hip.
- Ground contact: a **soft dark blob/contact shadow** under the feet, plus a directional shadow cast toward the camera-left.
- **Thin dark ink outlines** trace silhouettes and plank edges (hair rim, bridge planks, posts). This looks like an inverted-hull or post-process edge outline, about 1 px at this resolution.
- In the 10 fps strip the feet never leave their spots across all 58 frames. Changes are confined to a slight shoulder and hair shift, consistent with a subtle idle breathing loop.

---

## What this means for the build
1. **Camera:** a third-person follow camera with a gentle downward pitch, about 6–8 m behind the player, eye height a little above the head. The orbit stays stable while the player is idle.
2. **Look:** flat-shaded low-poly, soft directional shadows, distance fog toward mint. Water is a flat stylised plane in turquoise. Use outline-free shapes with strong silhouettes.
3. **Character:** a chibi build (big rounded head, boxy hoodie, short legs, mitt hands, shoulder bag). Variants: hair cap versus knitted beanie with pompom (the host avatar at 9.4 s).
4. **Idle:** about 1 s breathing loop. Walk and run timings are **not observable** in this footage, so they will be authored and tuned by eye.
5. **Interaction model:** walk up to a business NPC, get a pixel-font dialogue with 3 options (Show me your work / Upvote! / Bye), and "Show me your work" opens the full-width profile modal with the vote bar and tabs.
6. **HUD:** an account chip, day/night toggle and menu at top right. A vertical tool rail on the right: mute, outfit, chat, emote, location, map.
7. **Runtime:** the reference entry is a browser-native WebGL game served by Vite.
