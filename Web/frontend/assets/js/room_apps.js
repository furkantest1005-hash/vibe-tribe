// Interactive Brand PC & Studio Workspaces for all 10 Main Rooms (and any custom room).
// Preserves exact Challenge Brief URLs, adds hands-on interactive GUIs + audio feedback + Tommy Video Filming Studio.
import { h, fill, toast } from './api.js';
import * as audio from './audio.js';

let activeWin = null;
export function closeRoomApp() {
  if (activeWin) { activeWin.cleanup?.(); activeWin.remove(); activeWin = null; }
}

const extBtn = (label, url, accent = '#5CE1E6') =>
  h('a', { href: url, target: '_blank', rel: 'noopener', style: `display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:8px;background:${accent};color:#10151D;font:800 12px system-ui;text-decoration:none;box-shadow:0 3px 10px rgba(0,0,0,.25)`, onclick: () => audio.sfx.applePop?.() }, `${label} ↗`);

export function openRoomApp(slug, { room, openPhone, openProfile, W, P } = {}) {
  closeRoomApp();
  audio.sfx.open?.();
  const profile = room?.content?.profile || {};
  const theme = room?.content?.room?.theme || {};
  const accent = theme.accent || '#5CE1E6';
  const siteUrl = profile.primary_link?.url || room?.website || 'https://dollarvibeclub.com';

  const body = h('div', { style: 'padding:16px;overflow:auto;flex:1;display:grid;gap:12px;align-content:start' });
  const timers = [];
  const cleanup = () => timers.forEach(id => { clearInterval(id); clearTimeout(id); cancelAnimationFrame(id); });

  const win = h('div', { style: `width:min(760px,94vw);max-height:min(620px,86vh);background:rgba(16,22,34,.94);backdrop-filter:blur(22px) saturate(1.5);color:#F4F1EA;border:2px solid ${accent};border-radius:16px;box-shadow:0 26px 70px rgba(0,0,0,.65);display:flex;flex-direction:column;overflow:hidden;font-family:system-ui` });
  win.cleanup = cleanup;

  const topBar = h('div', { style: `background:linear-gradient(90deg,rgba(14,22,38,.98),rgba(28,44,72,.92));padding:10px 14px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.1)` },
    h('div', { style: 'display:flex;align-items:center;gap:10px' },
      h('span', { style: `width:11px;height:11px;border-radius:50%;background:${accent};box-shadow:0 0 10px ${accent}` }),
      h('b', { style: 'font-size:13.5px;letter-spacing:.03em' }, `${(room?.name || slug).toUpperCase()} · INTERACTIVE WORKSPACE`),
      h('span', { style: 'font:600 11px monospace;color:#9BB0CB' }, siteUrl.replace(/^https?:\/\//, ''))),
    h('div', { style: 'display:flex;gap:8px;align-items:center' },
      room ? h('button', { type: 'button', style: 'background:#223048;color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:7px;padding:5px 9px;font:700 11.5px system-ui;cursor:pointer', onclick: () => { closeRoomApp(); openProfile?.(room.slug); } }, '📋 Profile') : null,
      extBtn('Open Website', siteUrl, accent),
      h('button', { type: 'button', id: 'roomAppClose', 'aria-label': 'Close workspace', style: 'background:#E5484D;color:#fff;border:0;border-radius:7px;width:26px;height:26px;cursor:pointer;font-weight:900', onclick: closeRoomApp }, '×')));

  if (slug === 'tommyyipxyz') {
    // Tommy's Video Filming & Live Build Studio + 1:1 YouTube Launcher
    let rec = false, sec = 0, takes = JSON.parse(localStorage.getItem('vt.tommy.takes') || '[]');
    const cv = h('canvas', { width: 520, height: 220, style: 'width:100%;height:auto;border-radius:12px;border:1.5px solid #2F384A;background:#090C12' });
    const ctx = cv.getContext('2d');
    const titleIn = h('input', { value: 'Live AI Build: Zero to Working App (Full Fixes)', style: 'flex:1;padding:8px 10px;border-radius:8px;border:1.5px solid #303A4D;background:#0C111B;color:#fff;font:600 13px system-ui' });
    const statusEl = h('div', { style: 'font:700 12.5px monospace;color:#5CE1E6' }, 'READY ON CAMERA · 4K 60FPS · BELGIUM STUDIO');
    const takesList = h('div', { style: 'display:grid;gap:6px' });
    const paintTakes = () => fill(takesList, ...(takes.length ? takes.slice(0, 4).map(t =>
      h('div', { style: 'background:#0D131F;border:1px solid #263147;border-radius:8px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center' },
        h('span', { style: 'font-size:12.5px' }, `🎬 ${t.title} (${t.sec}s)`),
        h('span', { style: 'font:700 11px monospace;color:#7EE04A' }, 'PUBLISHED TO STUDIO'))) : [h('span', { style: 'font-size:12px;color:#8FA4BF' }, 'Press "Start Filming" to shoot a live coding video in Tommy’s studio!')]));

    const drawCam = (tMs) => {
      const t = tMs * 0.001, cw = cv.width, ch = cv.height;
      ctx.fillStyle = '#0D131E'; ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.strokeRect(14, 14, cw - 28, ch - 28);
      // animated character silhouette / coding screen waveform
      for (let i = 0; i < 24; i++) {
        const bh = rec ? (18 + Math.abs(Math.sin(t * 7 + i * 0.6)) * 68) : (8 + Math.abs(Math.sin(t * 2 + i * 0.4)) * 18);
        ctx.fillStyle = rec ? (i % 3 === 0 ? '#FF4B40' : '#F2C06B') : '#5CE1E6';
        ctx.fillRect(28 + i * 19, ch - 28 - bh, 11, bh);
      }
      ctx.fillStyle = rec ? '#FF3B30' : '#7EE04A';
      ctx.beginPath(); ctx.arc(32, 34, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 14px monospace';
      ctx.fillText(rec ? `REC ● 00:${String(sec).padStart(2, '0')} · @TOMMYYIPXYZ` : 'STUDIO PREVIEW · STANDBY · 305K SUBS', 48, 39);
      ctx.fillStyle = '#9BB0CB'; ctx.font = '12px monospace';
      ctx.fillText(`SCENE: ${titleIn.value.slice(0, 48)}`, 28, 66);
      timers.push(requestAnimationFrame(drawCam));
    };
    timers.push(requestAnimationFrame(drawCam));
    timers.push(setInterval(() => { if (rec) { sec++; statusEl.textContent = `● RECORDING LIVE TAKE: ${sec}s — AUDIO & SCREEN ACTIVE`; } }, 1000));

    paintTakes();
    fill(body,
      cv,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, titleIn,
        h('button', { type: 'button', class: 'btn small danger', onclick: () => {
          rec = !rec;
          audio.sfx.cameraRec?.(rec);
          if (rec) { sec = 0; W?.emote?.('cheer', 1.2); statusEl.textContent = '● RECORDING LIVE TAKE: 0s'; }
          else {
            takes.unshift({ title: titleIn.value.trim() || 'Live AI Build', sec: Math.max(1, sec) });
            localStorage.setItem('vt.tommy.takes', JSON.stringify(takes.slice(0, 8)));
            paintTakes(); P?.addCoins?.(3, 'studio'); audio.sfx.quest?.();
            statusEl.textContent = `✓ SAVED TAKE (${sec}s)! +3 COINS`; toast('Video recorded & saved to Tommy Studio (+3 coins)!');
          }
        } }, '🎬 Start / Stop Filming'),
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { closeRoomApp(); openPhone?.('youtube'); } }, '▶ Open @TOMMYYIPXYZ YouTube UI'),
        extBtn('YouTube Channel', 'https://youtube.com/@TOMMYYIPXYZ', '#FF4B40'),
        extBtn('DollarVibeClub', 'https://dollarvibeclub.com', '#E4B24A')),
      statusEl,
      h('h4', { style: 'margin:4px 0 0;color:#F2C06B' }, 'Recorded Studio Takes'),
      takesList);
  } else if (slug === 'colateral') {
    let nodes = JSON.parse(localStorage.getItem('vt.colateral.nodes') || '["Prompt Brief","AI Code Agent","UI Canvas","Live Preview"]');
    const inNode = h('input', { placeholder: 'Add AI tool / note card to canvas…', style: 'flex:1;padding:8px 10px;border-radius:8px;border:1.5px solid #303A4D;background:#0C111B;color:#fff' });
    const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px' });
    const paint = () => fill(grid, ...nodes.map((n, idx) =>
      h('div', { style: 'background:#1B1730;border:2px solid #7A5AE0;border-radius:10px;padding:10px;display:grid;gap:6px' },
        h('b', { style: 'color:#B9A7F2;font-size:12.5px' }, `◈ ${n}`),
        h('span', { style: 'font-size:11px;color:#9BB0CB' }, 'Synced on CoLateral Canvas'),
        h('button', { type: 'button', style: 'justify-self:end;background:#2C244A;color:#fff;border:0;border-radius:5px;padding:3px 7px;font-size:11px;cursor:pointer', onclick: () => { nodes.splice(idx, 1); localStorage.setItem('vt.colateral.nodes', JSON.stringify(nodes)); audio.sfx.typing?.(1); paint(); } }, 'Remove'))));
    paint();
    fill(body,
      h('p', { style: 'margin:0;color:#C2D0E2;font-size:13px' }, 'Nic Vandewetering (Ontario, Canada) · 10 licenses sold (3 Dec 2026) · CA$139 one-time license.'),
      h('div', { style: 'display:flex;gap:8px' }, inNode,
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { const v = inNode.value.trim(); if (!v) return; nodes.push(v); localStorage.setItem('vt.colateral.nodes', JSON.stringify(nodes)); audio.sfx.typing?.(3); inNode.value = ''; paint(); } }, '+ Add Canvas Card')),
      grid,
      h('div', {}, extBtn('Explore CoLateral.com', 'https://colateralai.com', '#B9A7F2')));
  } else if (slug === 'breezedeploy') {
    const cmdIn = h('input', { value: 'deploy ./my-ai-app --port 8787', style: 'flex:1;padding:8px 10px;border-radius:8px;border:1.5px solid #303A4D;background:#070B12;color:#7EE04A;font:600 13px monospace' });
    const term = h('pre', { style: 'background:#070B12;border:1.5px solid #263852;border-radius:10px;padding:12px;margin:0;font:12px/1.5 monospace;color:#A8D8EA;min-height:130px;white-space:pre-wrap' }, '$ Ready. Type a chat deploy command to ship a live URL…');
    fill(body,
      h('div', { style: 'display:flex;gap:8px' }, cmdIn,
        h('button', { type: 'button', class: 'btn small primary', onclick: () => {
          audio.sfx.deployBuild?.();
          term.textContent = `$ ${cmdIn.value}\n→ Packing workspace…\n→ Uploading container bundle to Breezedeploy Cloud…\n→ Healthcheck /healthz [200 OK]\n✅ LIVE: https://vibetribe-islands.apps.breezedeploy.dev`;
          toast('Deploy simulated successfully!');
        } }, '🚀 Run Chat Deploy')),
      term,
      h('div', {}, extBtn('Open breezedeploy.dev', 'https://breezedeploy.dev', '#5CE1E6')));
  } else if (slug === 'vital') {
    const st = JSON.parse(localStorage.getItem('vt.vital') || '{"water":4,"workouts":1,"kcal":1650}');
    const stats = h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:10px' });
    const paint = () => fill(stats,
      h('div', { style: 'background:#10291B;border:2px solid #5DBB63;border-radius:10px;padding:12px;text-align:center' }, h('div', { style: 'font-size:22px;font-weight:900;color:#7EE04A' }, `${st.water} / 8`), h('div', { style: 'font-size:12px' }, '💧 Water Glasses')),
      h('div', { style: 'background:#10291B;border:2px solid #5DBB63;border-radius:10px;padding:12px;text-align:center' }, h('div', { style: 'font-size:22px;font-weight:900;color:#7EE04A' }, `${st.workouts}`), h('div', { style: 'font-size:12px' }, '🏋️ Workouts Today')),
      h('div', { style: 'background:#10291B;border:2px solid #5DBB63;border-radius:10px;padding:12px;text-align:center' }, h('div', { style: 'font-size:22px;font-weight:900;color:#7EE04A' }, `${st.kcal} kcal`), h('div', { style: 'font-size:12px' }, '🥗 Daily Food')));
    const save = () => localStorage.setItem('vt.vital', JSON.stringify(st));
    paint();
    fill(body, stats,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { st.water++; save(); audio.sfx.waterPour?.(); paint(); toast('+1 Water logged!'); } }, '💧 +1 Water'),
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { st.workouts++; save(); W?.buff?.('speed', 60); audio.sfx.buy?.(); paint(); toast('Workout logged! Speed buff active 60s!'); } }, '💪 Log Workout (+Speed)'),
        h('button', { type: 'button', class: 'btn small', onclick: () => { st.kcal += 420; save(); audio.sfx.applePop?.(); paint(); } }, '🥗 +Meal (420 kcal)'),
        extBtn('Open VITAL App', 'https://vital-web-sigma.vercel.app', '#7EE04A')));
  } else if (slug === 'dollarvibeclub') {
    const notes = JSON.parse(localStorage.getItem('vt.dvc.notes') || '["Welcome builders to the Virtual Square!","Shipping Solo Buildathon projects live today!"]');
    const noteIn = h('input', { placeholder: 'Post to the DollarVibeClub square wall…', style: 'flex:1;padding:8px 10px;border-radius:8px;border:1.5px solid #4A3A1E;background:#141008;color:#fff' });
    const list = h('div', { style: 'display:grid;gap:6px' });
    const paint = () => fill(list, ...notes.slice(0, 6).map(n => h('div', { style: 'background:#1C160C;border:1px solid #4A3A1E;border-radius:8px;padding:8px 10px;font-size:12.5px' }, `🪙 ${n}`)));
    paint();
    fill(body,
      h('p', { style: 'margin:0;color:#F2C06B;font-size:13px' }, 'Virtual Square for the Vibe Club community (separate destination from @TOMMYYIPXYZ YouTube).'),
      h('div', { style: 'display:flex;gap:8px' }, noteIn,
        h('button', { type: 'button', class: 'btn small gold', onclick: () => { if (!noteIn.value.trim()) return; notes.unshift(noteIn.value.trim()); localStorage.setItem('vt.dvc.notes', JSON.stringify(notes)); audio.sfx.coin?.(); noteIn.value = ''; paint(); } }, 'Post Note')),
      list,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, extBtn('Visit DollarVibeClub.com', 'https://dollarvibeclub.com', '#E4B24A'), extBtn('Watch TOMMYYIPXYZ YouTube', 'https://youtube.com/@TOMMYYIPXYZ', '#FF4B40')));
  } else if (slug === 'b2g-pomodoro') {
    let left = 25 * 60, running = false;
    const clock = h('div', { style: 'font:900 44px monospace;color:#F29A4A;text-align:center;padding:18px;border-radius:12px;background:linear-gradient(135deg,#241910,#151F2B);border:2px solid #F29A4A' }, '25:00');
    const paint = () => { clock.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`; };
    timers.push(setInterval(() => { if (!running) return; if (left > 0) { left--; paint(); } else { running = false; audio.sfx.pomoBell?.(); toast('Focus session complete! 🔔'); } }, 1000));
    fill(body, clock,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center' },
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { running = !running; audio.sfx.pomoBell?.(); toast(running ? '25:00 Focus started 🔔' : 'Paused'); } }, '⏱️ Start / Pause Focus'),
        h('button', { type: 'button', class: 'btn small', onclick: () => { left = 25 * 60; running = false; paint(); audio.sfx.tick?.(); } }, '↺ Reset 25:00'),
        h('button', { type: 'button', class: 'btn small', onclick: () => { left = 5 * 60; running = false; paint(); audio.sfx.tick?.(); } }, '☕ 5:00 Break'),
        extBtn('Open B2GPomodoro.me', 'https://b2gpomodoro.me', '#F29A4A')));
  } else if (slug === 'novafront') {
    const slotIn = h('input', { type: 'date', value: '2026-12-10', style: 'padding:8px;border-radius:8px;background:#0F1726;color:#fff;border:1px solid #304569' });
    const nameIn = h('input', { placeholder: 'Client name / project…', style: 'flex:1;padding:8px 10px;border-radius:8px;background:#0F1726;color:#fff;border:1px solid #304569' });
    const msg = h('p', { style: 'margin:0;color:#7EE04A;font-size:12.5px' }, 'Pick a date to test NovaFront’s instant freelancer booking flow:');
    fill(body, msg,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, nameIn, slotIn,
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { audio.sfx.accept?.(); msg.textContent = `✓ Booked demo portfolio consult for ${nameIn.value || 'Client'} on ${slotIn.value}!`; toast('Booking confirmed!'); } }, '📅 Book Consult')),
      h('div', {}, extBtn('Visit NovaFront.cc', 'https://novafront.cc', '#4F7DF3')));
  } else if (slug === 'hey-quad') {
    const log = h('div', { style: 'background:#0D1C1E;border:1.5px solid #1FA6A0;border-radius:10px;padding:12px;font-size:13px;line-height:1.5' }, 'AI Receptionist standing by. Click "Simulate Incoming Call" to hear the live switchboard.');
    fill(body, log,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { type: 'button', class: 'btn small primary', onclick: () => {
          audio.sfx.phoneRing?.();
          log.innerHTML = '📞 <b>Incoming Call (+1 555-0194)</b><br><span style="color:#72C6BD">Hey Quad AI:</span> "Hi! Thanks for calling. I can answer your questions or book an appointment straight onto the team calendar!"';
          setTimeout(() => audio.speak?.('Hello! Thanks for calling Hey Quad. How can our AI receptionist route your call today?', 'guide'), 650);
        } }, '📞 Simulate Incoming Call'),
        extBtn('Try HeyQuad.com', 'https://heyquad.com', '#1FA6A0')));
  } else if (slug === 'yiplabs-be') {
    const out = h('div', { style: 'background:#0D161E;border:1.5px solid #21759B;border-radius:10px;padding:12px;font:12.5px/1.5 monospace;color:#9CCBE3' }, 'Custom WordPress Stack · Hunter (Belgium) · Ready for block assembly.');
    fill(body, out,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { type: 'button', class: 'btn small primary', onclick: () => { audio.sfx.typing?.(4); out.textContent = '✓ Compiled custom Gutenberg blocks · 0 bloat plugins · Lighthouse 99/100 Performance! Built cleanly by Hunter.'; } }, '🧱 Build Custom WP Stack'),
        extBtn('Visit YipLabs.be', 'https://yiplabs.be', '#9CCBE3')));
  } else if (slug === 'vestige') {
    const storyText = 'Across ancient Athens and sunlit coastal temples, Vestige preserves stories of history and myth — crafted so any visitor can read or listen chapter by chapter.';
    fill(body,
      h('div', { style: 'background:#1F1810;border:2px solid #8C6A3F;border-radius:10px;padding:14px;font:14px/1.6 Georgia,serif;color:#F3EBDC' }, storyText),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { type: 'button', class: 'btn small gold', onclick: () => { audio.sfx.page?.(); audio.speak?.(storyText, 'elder'); toast('Narrating Vestige story…'); } }, '🔊 Listen Aloud (Narrator)'),
        extBtn('Open LearnVestige.app', 'https://learnvestige.app', '#E4B24A')));
  } else {
    fill(body,
      h('p', { style: 'margin:0;color:#C2D0E2' }, profile.story || profile.tagline || 'Welcome to this custom Vibe Tribe room workspace!'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, extBtn('Open Project Link', siteUrl, accent)));
  }

  win.append(topBar, body);
  activeWin = h('div', { style: 'position:fixed;inset:0;z-index:92;background:rgba(8,12,20,.65);display:grid;place-items:center', onclick: (e) => { if (e.target === win.parentNode) closeRoomApp(); } }, win);
  activeWin.cleanup = cleanup;
  document.body.append(activeWin);
}
