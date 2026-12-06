# Vibe Tribe: 200 ideas derived from the room brief

Source: the room brief PDF the server generates (`/api/v1/brief.pdf`, built in `Backend/src/brief.mjs`): three submission routes
(web, API key, MCP), private drafts, admin review, 1024/2048 px transparent PNG with a fixed camera and palette, object catalog,
branding slots, public profile at `/vibe/p/<slug>`, votes that add floors.

Status: **✅ built** (commit) · **◐ partly there** · **○ not built**. Nothing below claims more than the code does.

## Ranking: the 20 strongest (impact for a visitor or judge ÷ effort)

| # | Idea | Why it ranks high | Status |
|---|---|---|---|
| 1 | One-click deep link opens the room profile on the map (C1) | every shared link lands on a real room | ✅ existing, re-checked 2026-12-06 |
| 2 | Hover lift + outline for every building and plot (C2) | the map reads as interactive at a glance | ✅ 119655f |
| 3 | Room card: ETA, walk there, teleport, GPS, embed (C3) | turns the map into a navigation tool | ✅ 119655f |
| 4 | Upvote / save / share straight from the card (D1) | voting is the core loop of the brief | ✅ existing |
| 5 | Ragdoll + get-up when you run into people (F1) | memorable physical comedy, own code | ✅ 47769a5 |
| 6 | Punch with HUD, cooldown and combo (F2) | gives the walk mode a verb | ✅ 47769a5 |
| 7 | Street scenes + talkable people on empty islands (G1) | the outer islands stop feeling empty | ✅ 460e439 |
| 8 | Interior interactions in every civic building (H1) | each door leads to something to do | ✅ d15cb38 |
| 9 | Real recorded CC0 sounds (J1) | synth only goes so far | ✅ 96d570d, 107ff4f (32 CC0 samples) |
| 10 | Category filter + search in the room directory (C4) | find rooms by what they do | ✅ existing |
| 11 | QR code on the room profile (D2) | rooms can be shared at the event | ✅ dcd1fc3 (real QR encoder) |
| 12 | Map growth view: floors from votes (C5) | makes the "10 votes = 1 floor" rule visible | ✅ dcd1fc3 |
| 13 | Layout preview of a free plot before you apply (B1) | lowers the barrier to open a room | ✅ dcd1fc3 |
| 14 | Call a boat / helicopter from the map (I1) | fast travel with a show | ✅ dcd1fc3 |
| 15 | Measure tool on the map (C6) | distances between rooms | ✅ dcd1fc3 |
| 16 | Detailed player character (E1) | you look at it all the time | ✅ a78b922 |
| 17 | Procedural textures for ground and walls (G2) | richer look without image downloads | ✅ 148931f |
| 18 | Detailed planes / ferry / boats (I2) | vehicles are on screen often | ✅ 962f0e7 |
| 19 | Live PNG validator feedback while uploading (A1) | fewer rejected drafts | ✅ existing (`/api/png/check`) |
| 20 | Admin review notes visible in the account (B2) | closes the review loop | ✅ existing (notify on decision) |

## A · Brief, agent and upload flow
1. ✅ Live PNG validator feedback before upload (alpha, size, edge margin).
2. ✅ Brief PDF downloads only after an agent connects.
3. ✅ MCP over API key: initialize, tools/list, update draft, status.
4. ✅ MCP OAuth 2.1 (DCR + PKCE) account linking.
5. ✅ API key revocation stops the agent at once.
6. ○ Side-by-side diff of draft vs. live version.
7. ○ Overlay preview: drop the PNG onto the template grid in the browser.
8. ○ Palette checker that lists colours far from the world palette.
9. ○ Camera-angle checker (detects wrong yaw from floor edges).
10. ○ Agent activity log per room in the account.
11. ○ "Copy MCP config" buttons for common clients.
12. ○ Example room PNG pack to download with the brief.
13. ○ Upload progress + resume for 2048 px files.
14. ○ Brief in more languages.
15. ○ Branding-slot live preview (colours, sign text).
16. ○ Webhook when a draft is approved.
17. ○ Short "why rejected" templates for admins.
18. ○ Rate-limit status shown to the agent in plain words.
19. ○ Test-mode key that cannot submit.
20. ○ Checklist in the account that ticks off MCP / key / PDF / PNG.

## B · Rooms, review and building
1. ✅ Layout preview of a free plot before applying (dcd1fc3).
2. ✅ Admin note shown to the owner on rejection.
3. ✅ Edits stay private until the next approval.
4. ✅ Edit-room shortcut from the map card (own rooms only, 119655f).
5. ○ Room versions timeline with thumbnails.
6. ○ Scheduled go-live time.
7. ○ Co-owner invitations.
8. ○ Room "open hours" sign.
9. ○ Room tags beyond one category.
10. ○ Neighbour suggestions when picking a plot.
11. ○ Admin bulk review with keyboard shortcuts.
12. ○ Admin heatmap of pending plots.
13. ○ Baseline reset history.
14. ○ Seasonal room skins.
15. ○ Room sign text animated (ticker).
16. ○ Interior furniture from the object catalog.
17. ○ Owner analytics: visits, votes per day.
18. ○ "Featured work" carousel images.
19. ○ Guestbook moderation tools.
20. ○ Export room as a shareable card image.

## C · Map and discovery
1. ✅ Deep link `/vibe/p/<slug>` opens the profile.
2. ✅ Hover lift + white outline for civic buildings and plots.
3. ✅ ETA (walk / sprint), walk there, teleport, GPS on cards.
4. ✅ Directory search + category filter.
5. ✅ Growth view: preview floors from votes (dcd1fc3).
6. ✅ Measure tool (dcd1fc3).
7. ✅ Map screenshot button (dcd1fc3).
8. ○ Heat layer of recent votes.
9. ○ Night-mode map lighting.
10. ○ Mini-map follows the player.
11. ○ Pins / personal bookmarks on the map.
12. ○ Route line drawn for "walk there".
13. ○ District labels that fade with zoom.
14. ○ Random "surprise me" room.
15. ○ Recently approved rooms highlighted.
16. ○ Country filter on the map itself.
17. ○ Compare two rooms.
18. ○ Keyboard map navigation.
19. ○ Map legend.
20. ○ Shareable map view URL (camera position).

## D · Social and voting
1. ✅ Upvote / downvote, one per member, changeable.
2. ✅ QR code + embed + profile link (dcd1fc3 real QR encoder).
3. ✅ Save / bookmark rooms.
4. ✅ Guestbook per room.
5. ✅ Follow a room.
6. ○ Vote streak badge.
7. ○ Weekly top-rooms board in the Town Hall.
8. ○ Visitor counter on the room sign.
9. ○ Emote reactions inside rooms.
10. ○ Group tours led by a guide NPC.
11. ○ Friend list.
12. ○ Shared photo mode.
13. ○ Room events calendar.
14. ○ "Ask the owner" message.
15. ○ Achievement for visiting every district.
16. ○ City-wide vote (device-only today, d15cb38) synced to the server.
17. ○ Live "who is here" count per island.
18. ○ Postcards sent from a room.
19. ○ Spectator mode for judges.
20. ○ Share a replay of a punch-ragdoll moment.

## E · Character and animation
1. ✅ More detailed player model (hands, shoes, hair layers, a78b922).
2. ✅ Per-limb hierarchical animation (walk, run, ride, sit).
3. ✅ Ragdoll pose blending on top of the rig (47769a5).
4. ✅ Punch pose with wind-up and follow-through (47769a5).
5. ○ Idle fidgets after standing still.
6. ○ Look-at: head turns to nearby NPCs.
7. ○ Foot planting on slopes.
8. ○ Wave emote at NPCs on talk.
9. ○ Swim strokes per arm.
10. ○ Carry items in hand.
11. ○ Outfit preview in the Mart mirror (d15cb38 opens the wardrobe).
12. ○ Hats that react to wind.
13. ○ Sitting variants (cross-legged, lean back).
14. ○ Dance moves synced to the stage beat.
15. ○ Blink + mouth shapes on speech.
16. ○ Character creator presets.
17. ○ Tired walk after long sprints.
18. ○ Shiver in rain.
19. ○ Celebrate pose after a quiz win.
20. ○ Pet that follows the player.

## F · Physics and play
1. ✅ Ragdoll on running into NPCs, get-up, English complaint.
2. ✅ Punch HUD with cooldown, combo, feedback.
3. ✅ Stagger for light hits, fall for strong ones.
4. ✅ NPCs sometimes flee after a hit.
5. ○ Pillow-fight arena (consensual, no NPC targets).
6. ○ Training dummy that counts hits.
7. ○ Push crates.
8. ○ Kick a ball on the beach.
9. ○ Slip on wet docks in rain.
10. ○ Trampoline at the festival.
11. ○ Water splash rings.
12. ○ Bounce on mushrooms.
13. ○ NPC police warns repeat punchers.
14. ○ Ragdoll for the player when hit by a bike.
15. ○ Fishing tug-of-war.
16. ○ Snowball throw in winter.
17. ○ Domino benches.
18. ○ Wind pushes balloons.
19. ○ Physics-based flags.
20. ○ Sandcastle building.

## G · World detail and graphics
1. ✅ 51 street scenes with 49 talkable people (460e439).
2. ✅ Procedural textures (planks/masonry walls, grass ground mottling, 148931f).
3. ○ Wet ground reflections in rain.
4. ○ Shoreline foam.
5. ○ Wind-swayed trees.
6. ○ Window lights at night per room.
7. ○ Fog layers at dawn.
8. ○ Bird flocks.
9. ○ Fireflies at night.
10. ○ Seasonal decorations.
11. ○ Lens flare at sunset.
12. ○ Footprints on sand.
13. ○ Street lamps with light pools.
14. ○ Clouds with shadows.
15. ○ Market stalls that open in the morning.
16. ○ Graffiti walls for members.
17. ○ Floating lanterns event.
18. ○ Harbour cranes.
19. ○ Animated waterfalls.
20. ○ Ambient occlusion on merged batches.

## H · Interiors and mini-games
1. ✅ Town Hall vote kiosk + chronicle (d15cb38).
2. ✅ Mart inspect + try-on.
3. ✅ Café barista recipes.
4. ✅ Arcade NEON MEMORY.
5. ✅ Library quiz.
6. ✅ PD live monitors.
7. ✅ Hospital first-aid rhythm trainer.
8. ✅ Cinema trailer choice.
9. ○ Arcade: third cabinet (reaction game).
10. ○ Café: latte art drawing.
11. ○ Library: reading nook with room stories.
12. ○ Hospital: X-ray scanner animation.
13. ○ PD: lost-and-found quest.
14. ○ Town Hall: council meeting cut-scene.
15. ○ Mart: receipt printer.
16. ○ Cinema: seat choice + popcorn.
17. ○ Hotel: room key quest.
18. ○ Lighthouse: lamp-rotation puzzle.
19. ○ Gym: rhythm workout.
20. ○ Music studio: loop sequencer.

## I · Vehicles and travel
1. ✅ Call a boat or helicopter from the map (dcd1fc3).
2. ✅ More detailed planes, ferry and boats (962f0e7).
3. ✅ Ferry rides between 14 stations.
4. ✅ Balloon and flight rides.
5. ○ Bike bells and lights.
6. ○ Boat wake trail.
7. ○ Airport departures board.
8. ○ Ferry timetable sign.
9. ○ Jet-ski rental.
10. ○ Cable car between islands.
11. ○ Train around the main island.
12. ○ Taxi NPC that drives you.
13. ○ Seaplane landing animation.
14. ○ Cargo ships on the horizon.
15. ○ Lighthouse beam guides boats.
16. ○ Submarine tour.
17. ○ Parking for scooters.
18. ○ Bike repair stand.
19. ○ Speed-boat race.
20. ○ Helicopter photo flight.

## J · Audio, performance and accessibility
1. ✅ Real CC0 sounds (boat engine + start live in 96d570d; 20 Kenney RPG/Digital/Casino SFX in 107ff4f).
2. ✅ Positional sound with distance roll-off.
3. ✅ English NPC speech via the Web Speech API.
4. ✅ Merged static batches + shader lift without extra draw calls.
5. ✅ Footstep samples per surface (Kenney RPG Audio CC0, 107ff4f).
6. ○ Real wave loop.
7. ○ Audio settings per channel.
8. ○ Subtitles for NPC speech in a log.
9. ○ Reduced-motion mode (no camera shake / ragdoll spin).
10. ○ Colour-blind safe map categories.
11. ○ Large UI mode.
12. ○ Keyboard-only interior navigation.
13. ○ Low-end preset auto-detect.
14. ○ LOD for distant NPCs.
15. ○ Occlusion culling for interiors.
16. ○ Texture atlas for signs.
17. ○ Frame-time graph in debug mode.
18. ○ Audio ducking during speech.
19. ○ Screen-reader labels on the map.
20. ○ Offline cache of the world shell.
