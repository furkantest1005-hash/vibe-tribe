# Vibe Tribe

An island city where every building is a member's room. Members join, pay a simulated one-time $10 listing,
connect their AI agent (MCP or API key) and build a room. Every route creates a **private draft**; nothing is
public until an admin approves it. Approved rooms appear on the map, get a share link `/vibe/p/<slug>` and grow
a floor tile for every 10 net votes.

- **Web world:** three.js (r187), drawn live in the visitor's browser, no build step. All 3D models are procedural
  (made in code from primitives); no third-party 3D assets.
- **Backend:** Node.js (built-in `node:sqlite`), no framework. Accounts, memberships, simulated payment, API keys,
  MCP server with OAuth 2.1 (dynamic client registration + PKCE), PDF room brief, transparent-PNG check and upload,
  admin review queue, votes, guestbook.
- **Unreal Engine:** the browser never runs Unreal. The app has a stream player and a stream broker for a
  server-rendered Pixel Streaming 2 video, but **this repository contains no UE5 project yet**; the stream
  button shows that honestly.

## Requirements

- Node.js **24 or newer** (uses the built-in `node:sqlite`)
- npm (only to fetch three.js for the frontend)

## Setup (local)

```bash
git clone <this repo> vibe-tribe && cd vibe-tribe
cd Web && npm install && cd ..        # fetches three.js into Web/node_modules (served at /vendor/)
cd Backend && npm start               # http://localhost:8787
```

On first start the server creates `Backend/data/` with the SQLite database, seeds the **ten demo projects** from
the brief (CoLateral, breezedeploy, TOMMYYIPXYZ, VITAL, DollarVibeClub, B2G Pomodoro, NovaFront, Hey Quad,
YipLabs.be, Vestige) and writes the local test accounts to `Backend/data/test-accounts.json`.

| Command (in `Backend/`) | What it does |
| --- | --- |
| `npm start` | Start the server (port `8787`, health check at `/healthz`) |
| `npm test` | 15 end-to-end tests over real HTTP against a fresh temporary database |
| `npm run reset` | Delete and re-create the local database |

Useful URLs: `/` (cinematic intro → 3D world), `/?skip=1` (straight into the world), `/?skip=1&debug` (FPS & stats overlay),
`/account` (membership, $10 simulation, agent connection & 40 MCP tools), `/builder` (detailed 3D interior & exterior room builder),
`/admin` (full review queue & world control), `/vibe/p/tommyyipxyz` (shared profile link).

## Admin & Judge Access (Tommy / Organizers — Brief p. 4, 9, 20)

Per the Challenge Brief, the database seeds admin & judge accounts on first start (`Backend/src/seed.mjs`):

* **Local setup:** Random per-install credentials are written to `Backend/data/test-accounts.json` (or set via `VT_PW_ADMIN`, `VT_PW_TOMMY`, `VT_PW_JUDGE1`, `VT_PW_JUDGE2`).
* **Live Breezedeploy Demo (`https://vibetribe-islands.apps.breezedeploy.dev/`):**

| Username | Role | Password (Live Demo) | State |
| --- | --- | --- | --- |
| `tommy` | `admin` | `TommyAdmin2026!` | member, $10 paid, full Admin OS & `/admin` access |
| `admin` | `admin` | `VibeAdmin2026!` | member, $10 paid, full Admin OS & `/admin` access |
| `judge1` | `member` | `JudgeOne2026!` | member, $10 paid, ready to connect MCP / API key |
| `judge2` | `member` | `JudgeTwo2026!` | member, $10 paid, ready to connect MCP / API key |
| `newmember` | `member` | *(see `test-accounts.json` locally)* | test full join + $10 simulated checkout flow |

### How Tommy & Admins Control Everything (In-Game + Web)

1. **Top-left `🛡️ Admin` Button (Password-Protected):** Right in the top-left HUD bar of the 3D world (`/`), click **`🛡️ Admin`**. You can only enter with an admin username & password (`tommy` / `admin`).
2. **Admin Command Isle & Animated 3D Control Room:** Travel or walk north past Review Hall across Command Bridge to **`ADMIN COMMAND ISLE`** (`ADMIN COMMAND HQ`). Step inside the large **3D Command Room** featuring live-updating animated wall & PC monitors, sit-able ergonomic chairs, hologram island map, and press **`F`** (or click the main console) to launch the **Integrated Windows Admin OS** directly inside the 3D game.
3. **Full World & Room Controls inside Admin OS / `/admin`:**
   - **Review Queue & All Rooms:** Inspect submitted room drafts in 3D, **Approve & Place on Map** onto any free edge cell, **Reject** with notes, teleport to any room, or adjust vote baselines (`+1 Floor` per 10 votes).
   - **World & Atmosphere:** Switch global time (`Auto`, `Day`, `Sunset`, `Night`), launch celebratory **Fireworks**, broadcast global world banner announcements, or jump directly to `ADMIN COMMAND HQ`.
   - **Live Props & NPCs:** Spawn/delete persistent 3D world props & talking NPCs live into the city.

## The Four Checks + 40 MCP Tools (Brief p. 6 & p. 20)

All three build routes unlock only after a real, authenticated agent call. Each creates a private draft (owners immediately see a private preview badge on their map, while visitors only see admin-approved rooms):

1. **MCP (`/mcp`, 40 tools automatically available):** On `/account`, copy the server URL (`https://<host>/mcp`) into Claude Code (`claude mcp add --transport http vibetribe https://<host>/mcp`), Codex, or Gemini CLI. Links via OAuth 2.1 (DCR + PKCE) **or** `Authorization: Bearer vt_key_...`. Connected AIs automatically receive **40 tools** (`tools/list`) to build & edit 12×12 room interiors, design building **exteriors** (`customize_building_exterior`), place props/NPCs/events in districts (`place_world_prop`, `spawn_world_npc`, `update_city_district`), control weather/time, and publish rooms. View all 40 tools live at `/api/mcp/tools` or on `/account`.
2. **API key (`/api/v1/*`):** Create a key on `/account` and call `/api/v1/me`, `/api/v1/rooms`, `/api/v1/rooms/:ref/submit` with `Authorization: Bearer vt_key_...`.
3. **PDF download:** `GET /api/v1/brief.pdf` (button on `/account`, unlocked after first agent call).
4. **Transparent PNG upload:** `POST /api/png/upload` — 1024×1024 (or 2048×2048) RGBA PNG with 32 px clear margins & isometric floor diamond alignment.

Then sign in as **`tommy`** or **`admin`** (via top-left `🛡️ Admin` or `/admin`) and approve the draft so it goes live for all visitors!

## Deploy

Any host that runs Node 24+ with a **persistent disk** works (a VPS, Render, Fly.io, Railway …).

1. Copy the repo, run `cd Web && npm install`.
2. Set environment variables:

   | Variable | Purpose |
   | --- | --- |
   | `PORT` | Port to listen on (default `8787`) |
   | `VT_PUBLIC_URL` | Public base URL, e.g. `https://vibetribe.example.com` (used in MCP/OAuth URLs and share links) |
   | `VT_SECRET` | Long random string for signing sessions (otherwise generated into the data dir) |
   | `VT_DATA_DIR` | Where the database and test accounts live (put it on the persistent disk) |
   | `VT_UPLOAD_DIR` | Where uploaded PNGs are stored (persistent disk) |
   | `VT_TRUST_PROXY=1` | Set when running behind a reverse proxy that terminates HTTPS |
   | `VT_PW_ADMIN`, `VT_PW_TOMMY`, `VT_PW_JUDGE1`, … | Optional fixed passwords for the seeded accounts |
   | `VT_SIGNALLING_URL`, `VT_STREAMER_URL`, `VT_STREAMERS`, `VT_UE_EXECUTABLE`, `VT_UE_SLOTS` | Only for a future Unreal Pixel Streaming server |

3. Start with `cd Backend && npm start` (or a process manager such as systemd or pm2).
4. Serve it over **HTTPS** (needed for OAuth with real agents), e.g. with Caddy:
   ```
   vibetribe.example.com {
     reverse_proxy localhost:8787
   }
   ```

## Licenses

- Code, concept, procedural models and design: original work for this entry.
- three.js: MIT license (`Web/node_modules/three/LICENSE` after `npm install`).
- Sound effects: CC0 1.0, listed in `Web/frontend/assets/audio/CREDITS.txt`.
- All characters, places and companies in the world are fictional, except the ten demo projects named in the brief.

More detail (German): `Documentation/README.md`.
