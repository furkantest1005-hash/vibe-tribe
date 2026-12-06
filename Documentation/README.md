# Vibe Tribe — Projektdokumentation

Stand dieser Dokumentation: **2026-12-05** (geprüft am lokalen Server `http://localhost:8787/`).

---

## 1. Projektüberblick & ehrliche Architektur-Abgrenzung

Vibe Tribe besteht aus einer laufenden Browser-3D-Welt, einem lokalen Node.js-Backend und einem vorbereiteten (noch nicht verbundenen) Streaming-Pfad für einen späteren Unreal-Engine-5-Build:

1. **Web-Welt (`Web/frontend/`) — aktiv & lauffähig:**
   - **Renderer:** Vanilla-ES-Module mit **Three.js r187**, ohne Build-Schritt (`main.js`, `game/world.js`).
   - **3D-Modelle & Optimierung:** 100 % prozedural im Code aus Three.js-Primitiven (`toon.js`, `character.js`, `dog.js`, `buildings.js`, `interior.js`, `flora.js`, `vehicles.js`) und GLSL-Planeten-Shadern (`systems/space-art.js`). Statische Geometrie wird per Vertex-Color-Batching und Spatial Chunk Culling (`toon.js`: `vtxToonMat`, `bakeGroupChunked`) für stabile Frameraten gebündelt. Keine externen 3D-Assets mit unklarer Lizenz.
   - **Audio & Sprachausgabe (`audio.js`):** Hybrides System aus **10 verifizierten CC0-1.0-Audiodateien** (`Web/frontend/assets/audio/`, siehe `CREDITS.txt`), Live-Web-Audio-Synthese (Radio, Umgebung, Wasserfall, Donner, Motor) sowie englischer NPC-Sprachausgabe über die Web Speech API (`window.speechSynthesis`).
2. **Backend (`Backend/src/server.mjs`) — aktiv auf Port `8787`:**
   - SQLite-Datenbank (`db.mjs`), Web-Sessions & Cookie-Auth, API-Keys (`/api/keys`, max. 5 aktive Keys), OAuth (`/oauth/*`), MCP-Endpunkt (`/mcp`), Agent-REST-API (`/api/v1/*`).
   - Mitgliedschaft & simulierte Listing-Zahlung (`POST /api/payments/listing`, `1000` Cents / `$10` Demo-Referenz).
   - Raum-Einreichung per JSON oder PNG-Template (`/api/v1/template`, `/api/png/check`, `/api/png/upload`), Admin-Freigabe (`/api/admin/queue`), öffentliche Profilseiten (`/vibe/p/<slug>`), Votes und Live-Gästebuch.
3. **Unreal Engine 5 / Pixel Streaming 2 (`Web/frontend/assets/js/stream-player.js`, `createStreamBroker`) — geplant:**
   - Vorgesehen als separater, serverseitig gerenderter Stream-Modus. Im Browser läuft **kein** Unreal Engine; bei aktiver Streaming-Verbindung zeigt der Browser ausschließlich ein vom Server geliefertes Video. Im aktuellen Repository existiert noch kein UE5-Projekt und keine aktive Blender-Export-Pipeline.

---

## 2. Verzeichnisstruktur

| Pfad | Aufgabe |
| --- | --- |
| `Backend/src/server.mjs` | HTTP-Server, API-Routen, Static-Serving, MCP & Stream-Broker |
| `Web/frontend/assets/js/main.js` | Einstiegspunkt, HUD, Dialoge, Item-/Station-Handler, `startSystems()` |
| `Web/frontend/assets/js/intro.js` | Intro-Sequenz (Kamerafahrt, Buchstaben, Gebäude-Drop, Portalflug) |
| `Web/frontend/assets/js/gui.js` | Phone (14 Apps inkl. `Order` & `911`), TribeOS-Laptop (`openLaptop`), Shop, Garderobe, Tablet-Browser (`openTablet` mit Lesezeichen & Zufallsraum), anpassbare 2D-Karte (`drawMap`) |
| `Web/frontend/assets/js/profile.js` | Öffentliche Raum-Profile (`/vibe/p/<slug>`), Voten, Live-Gästebuch, pulsierendes `ON AIR`-Signal & SVG-QR-Code-Sharing |
| `Web/frontend/assets/js/audio.js` | Hybrid-Audio (Web-Audio-Synth + lokale CC0-1.0-SFX aus `assets/audio/` + englische `speechSynthesis`-NPC-Stimmen) |
| `Web/frontend/assets/js/game/world.js` | Render-Loop, Kamera/Modi (`walk`/`inside`/`ride`/`map`/`cine`/`ext`), Sofort-Sichtbarkeit aller Gebäude & Inseln, Distanz-Shadow-Culling, Anti-Tunneling-Kollision |
| `Web/frontend/assets/js/game/worldgen.js` | `LANDS` (**14** Inseln), `BRIDGES` (**4** Brücken), `PIER`, `Vibe PD Station`, `Tribe Hospital`, `groundAt`, `collide` |
| `Web/frontend/assets/js/game/islands.js` | Insel-Bebauung (Skyport, Beach, Festival, Pine Ridge, Windmill Farm, Review Hall, Harbour, Lighthouse) |
| `Web/frontend/assets/js/game/expansion.js` | Launch Cape, Cascade Cove + Coral Bay, Maker Isle, **Ironrock Prison** (Multi-Zellen-Komplex), **Palm Marina** |
| `Web/frontend/assets/js/game/vehicles.js` | Überarbeitete Flugzeuge, Schiffe & Einsatzfahrzeuge (`airliner`, `propPlane`, `speedboat`, `sailboat`, `ferry`, `policeCruiser`, `ambulance`) |
| `Web/frontend/assets/js/game/buildings.js` | Prozedurale Gebäude-Hüllen (12 Stile) & Namensschilder |
| `Web/frontend/assets/js/game/interior.js` | **32** begehbare Innenräume inkl. Shops, **Vibe PD**, **Tribe Hospital**, **Ironrock Prison (5 Zellen + Mess Hall)** |
| `Web/frontend/assets/js/game/progress.js` | `QUESTS`, `ACH`, `SHOP`, `EMOTE_KEYS` & `localStorage`-Speicherstand |
| `Web/frontend/assets/js/game/systems/*.js` | **12** Spielsysteme (`atlas`, `dispatch`, `dogs`, `fx`, `heli`, `kit`, `maker`, `sea`, `space`, `town`, `vessels`, `weather` + `space-art`) |
| `Web/frontend/assets/world.css` | Styles für In-World-HUD, Phone, Tablet & TribeOS-Laptop |
| `Documentation/vibe-tribe-intro.mp4` | Aufzeichnung des unveränderten Original-Intros (1280×720, H.264, ~25 s) |

---

## 3. Starten & Testen

### Server starten
```powershell
Set-Location Backend
node src/server.mjs
```
Standard-Adresse: `http://localhost:8787/` (Healthcheck: `http://localhost:8787/healthz`).

### URL-Parameter
- `http://localhost:8787/` — Normaler Start mit Intro.
- `http://localhost:8787/?skip=1&debug` — Überspringt das Intro und blendet oben links FPS, Draw-Calls, Dreiecke, aktive NPCs, Quality-Tier und Tageszeit ein.
- `&timerloop` — Verwendet einen Timer statt `requestAnimationFrame`, damit Tests in versteckten/Headless-Tabs weiterlaufen.

### Browser-Konsole (`window.__vt`)
- **APIs:** `window.__vt` (Welt-API), `window.__vt.core` (Erweiterungs-API), `window.__vt.S` (Systeme: `fx`, `weather`, `sea`, `dogs`, `heli`, `town`, `maker`, `atlas`, `space`).
- **Bewegung:** `__vt.teleport(x, z, yaw, pitch)`, `__vt.portalTo('beach')` (sowie `main`, `airport`, `festival`, `forest`, `farm`, `cape`, `cove`, `maker`).
- **Raumfahrt:** `__vt.S.space.launch()`, `__vt.S.space.debug.toOrbit()`, `.land('moon' | 'saturn' | 'neptune')`, `.home()`.
- **Wetter & Events:** `__vt.S.weather.force('storm', 5)`, `.startFire()`, `.startTsunami()`.
- **Weitere Systeme:** `__vt.S.heli.board(0)`, `__vt.S.atlas.open()`, `__vt.S.sea.startDive()` (im Wasser), `__vt.S.maker.open()` (auf Maker Isle, Taste `B`), `__vt.S.town.rideZip(0)`, `__vt.S.town.startScuffle()`.

---

## 4. Weltaufbau & verifizierte Umfänge

- **Inseln (`LANDS`, 14):** `VIBE TRIBE CITY` (`main`), `REVIEW HALL` (`review`), `HARBOUR` (`dock`), `LIGHTHOUSE POINT` (`light`), `SUNSET BEACH` (`beach`), `TRIBE SKYPORT` (`airport`), `FESTIVAL ISLE` (`festival`), `PINE RIDGE` (`forest`), `WINDMILL FARM` (`farm`), `LAUNCH CAPE` (`cape`), `CASCADE COVE` (`cove`), `MAKER ISLE` (`maker`), `IRONROCK PRISON` (`prison`), `PALM MARINA` (`marina`).
- **Verbindungen & Transport:** **4** Brücken (`BRIDGES`), Hafen-Pier (`PIER`), **11** Schnellreise-Ziele (`PORTALS`), A\*-Fährrouten (`routeBetween`), Küsten-Charter (`vessels.js`: Speedboat, Sailboat, Ferry, Jet Ski mit dynamischer Wasser-Verfolgungskamera, animierter Heckwelle/Gischt, Free-Ride-Steuerung und 2D-in-3D-Zielkarte) sowie Telefon-Order- & 911-Dispatch-System (`dispatch.js`: Police Cruiser/Boat/Chopper & Ambulance; zivile Straßen-Autos wurden entfernt).
- **Fortschritt (`progress.js`):**
  - **18** Quests (`QUESTS`)
  - **36** Achievements (`ACH`)
  - **42** Shop-Items (`SHOP`)
  - **9** Emotes (`EMOTE_KEYS`, Tasten `1`–`9`)
- **Friedliche NPC-Welt (`systems/town.js`, `main.js`):** Alle **166** Außenwelt-NPCs plus Innenraum-NPCs sind auf Englisch ansprechbar (`E`, inkl. Multi-Themen-Dialogen und `speechSynthesis`-Stimmen); dazu **5** Spazier-Paare, **4** aktive Diskussions-Szenen (kein Kampf-/Schlag-System), animierte Obdachlosen-Schlafplätze (Decken, Kissen, Unterlagen) sowie Fahrradfahrer und Jogger.
- **Raumfahrt & Bewaffnung (`systems/space.js`, `space-art.js`):** `TRIBE-1`-Sternenjäger mit **3** umschaltbaren Waffensystemen (`G`: Quad Pulse Lasers, Heavy Plasma Spread, Seeker Missiles) und **9** Missionen auf Mond, Saturn und Neptun.
- **Karten-System (`gui.js`, `systems/atlas.js`):** Zentral platzierter Atlas auf dem Tribe Square `(0, 0)` (max. 1 Atlas pro Insel, Taste `F` / Klick), anpassbare 2D-/2D-in-3D-Karten mit Themes, Layern, Pins sowie weißer Umrandung und Pop-up beim Hovern über Gebäude und Inseln.
- **Maker-Baukasten (`systems/maker.js`):** **101** Werkzeuge/Bauelemente in **9** Kategorien (Taste `B` auf Maker Isle).
- **Raumfahrtprogramm (`systems/space.js`):** **9** Missionen (`MISSIONS`) auf Mond (`m1`–`m3`), Saturn (`s1`–`s3`) und Neptun (`n1`–`n3`) als eigenständige Spiel-Szenen (Spielwerte, keine reale Orbitalphysik).
- **Flugzeuge & Helikopter (`vehicles.js`, `systems/heli.js`):** Neu gebaute Detailmodelle (`airliner` mit Cockpitverglasung, Winglets & Turbinen, `propPlane` mit Sternmotorhaube & 3-Blatt-Propeller, `makeJet`, `makeLiner`, `makeHeli`).
- **TribeOS-Laptop (`gui.js`, `openLaptop`):** Integrierte Desktop-Oberfläche mit Statusleiste (Tageszeit, Tag/Nacht-Umschalter, Coins) und **6** Apps:
  1. `Browser`: Verzeichnis aller freigegebenen Member-Räume inkl. Profilseiten und Live-Gästebuch.
  2. `Islands`: Übersicht über alle **14** Inseln mit direktem Portal-Sprung bzw. Sky-View.
  3. `Quests`: Quest-Fortschritt, Abzeichen und Raumfahrt-Status.
  4. `Inbox`: Aktivitäten- und Nachrichten-Protokoll.
  5. `Radio`: Live-Steuerung des Web-Audio-Synths (`Island FM`, `Lagoon Lo-fi`, `Night Tide`, `Radio off`).
  6. `System`: Aktuelle Render-Metriken (FPS, Draw-Calls, Dreiecke), Katalogzahlen und transparente Anzeige des aktiven Render-Modus (Web vs. geplanter UE5-Stream).

---

## 5. Wichtige Backend-Endpunkte & Test-Accounts (`Backend/src/server.mjs`)

- **Accounts & Mitgliedschaft (`Backend/data/test-accounts.json`):** Beim ersten Start generiert das Seed-Skript lokale Demo-/Jury-Accounts (`admin`, `tommy`, `judge1`, `judge2`, `newmember`) sowie **10** geprüfte Demo-Räume. Endpunkte: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `POST /api/membership/join`, `POST /api/payments/listing`.
- **API-Keys & Agent-API:** `GET|POST /api/keys`, `DELETE /api/keys/:id`, `/api/v1/template`, `/api/v1/guidelines`, `/api/v1/brief.pdf`, `/api/v1/rooms*`, `/mcp`, `/oauth/*`.
- **Web-Welt & Öffentlichkeit:** `GET /api/world`, `GET /api/public/rooms/:slug`, `POST /api/public/rooms/:slug/vote`, `GET|POST /api/public/rooms/:slug/guestbook`.
- **Admin:** `GET /api/admin/queue`, `POST /api/admin/versions/:id/decision`, `POST /api/admin/rooms/:slug/baseline`, `GET /api/admin/activity`.
