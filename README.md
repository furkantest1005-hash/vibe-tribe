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
| `npm test` | 14 end-to-end tests over real HTTP against a fresh temporary database |
| `npm run reset` | Delete and re-create the local database |

Useful URLs: `/` (intro), `/?skip=1` (straight into the world), `/?skip=1&debug` (FPS and draw-call overlay),
`/account` (membership, payment, agent connection, build routes), `/builder` (web room builder),
`/admin` (review queue), `/vibe/p/tommyyipxyz` (a shared profile link).

## Judge access

The seed creates these accounts (passwords are random per install and listed in `Backend/data/test-accounts.json`;
set `VT_PW_<USERNAME>` before the first start to choose them, e.g. `VT_PW_TOMMY`):

| Username | Role | State |
| --- | --- | --- |
| `admin` | admin | member, paid |
| `tommy` | admin | member, paid |
| `judge1`, `judge2` | member | member, paid: ready to connect an agent |
| `newmember` | member | not yet a member: walk through join + $10 payment |

## The four checks (brief p.6 and p.20)

All three build routes unlock only after a real, authenticated agent call. Each creates a private draft.

1. **MCP:** on `/account`, copy the server URL (`https://<host>/mcp`) into your agent, e.g.
   `claude mcp add --transport http vibetribe https://<host>/mcp`. A browser tab opens to link the account (OAuth).
   Then ask the agent: "Build my Vibe Tribe room."
2. **API key:** create a key on `/account` and have the agent send room data with
   `Authorization: Bearer vt_key_…` (the template and art guidelines are served to the agent).
3. **PDF download:** "Download room brief (PDF)" on `/account`.
4. **Transparent PNG upload:** drop the 1024 × 1024 (or 2048 × 2048) PNG with alpha (≤ 4 MB) on `/account`.

Then sign in as `admin` or `tommy`, open `/admin`, and approve or reject the draft. Approved rooms appear on the map.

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
