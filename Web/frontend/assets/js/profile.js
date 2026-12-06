// Full-width public profile (matches the reference: breadcrumb bar, serif headline + building art, vote bar, tabs).
// Used live in the world overlay, on /vibe/p/<slug>, and as desktop/mobile previews in the admin queue.
import { h, copy, toast, post, get, errText } from './api.js';
import { mountRoomPreview } from './room3d.js';
import { qrSvg } from './qr.js';
import * as P from './game/progress.js';

const AVATAR_BG = c => c || '#3C7DDB';

/**
 * @param data   { slug, name, sample, content, image, votes, url } (public profile shape) or a draft wrapper
 * @param opts   { preview: bool, onClose(), onVoted(votes), signedIn: bool, onEnterRoom() }
 */
export function renderProfile(data, opts = {}) {
  const p = data.content.profile, room = data.content.room || {};
  const votes = data.votes || { net: 0, tiles: 1, to_next_tile: 10, votes_per_tile: 10, my_vote: 0 };
  const accent = room.theme?.accent || '#3C7DDB';
  const shareUrl = `${location.origin}/vibe/p/${data.slug}`;
  let tab = 'story';

  const art = h('div', { class: 'art' });
  const voteMeter = h('div', { class: 'meter' });
  const upBtn = h('button', { class: 'btn small', onclick: () => vote(votes.my_vote === 1 ? 0 : 1) }, '↑ Upvote');
  const downBtn = h('button', { class: 'btn small', onclick: () => vote(votes.my_vote === -1 ? 0 : -1) }, '↓ Downvote');
  const tabBody = h('div', { class: 'body' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });

  function paintVotes() {
    const into = Math.max(0, votes.net) % votes.votes_per_tile;
    voteMeter.replaceChildren(
      h('div', {}, h('b', {}, `${votes.net} net votes`), ` · ${votes.tiles} tile${votes.tiles === 1 ? '' : 's'} high`),
      h('div', { class: 'bar' }, h('i', { style: `width:${(into / votes.votes_per_tile) * 100}%` })),
      h('div', { class: 'hint' }, `${votes.to_next_tile} more vote${votes.to_next_tile === 1 ? '' : 's'} add a floor. One vote each, and you can change yours.`),
    );
    upBtn.classList.toggle('on', votes.my_vote === 1);
    downBtn.classList.toggle('on', votes.my_vote === -1); downBtn.classList.toggle('down', votes.my_vote === -1);
  }
  async function vote(value) {
    if (opts.preview) return toast('Preview: voting is disabled');
    if (!opts.signedIn) return toast('Sign in as a member to vote (Account)');
    try {
      const r = await post(`/api/public/rooms/${data.slug}/vote`, { value });
      Object.assign(votes, r); paintVotes();
      if (r.tiles_changed > 0) toast(`${p.name} just grew to ${r.tiles} tiles!`);
      else if (r.tiles_changed < 0) toast(`${p.name} dropped to ${r.tiles} tile${r.tiles === 1 ? '' : 's'}`);
      opts.onVoted?.(r);
    } catch (e) { toast(errText(e)); }
  }

  function renderTab() {
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    const glance = h('div', { class: 'glance' },
      ...[['Problem', p.problem], ['Audience', p.audience], ['Price', p.price], ['Location', p.location], ['Category', p.category]].filter(([, v]) => v).map(([k, v]) => h('div', {}, h('small', {}, k), v)),
      p.metric ? h('div', {}, h('small', {}, `${p.metric.label} · as of ${p.metric.as_of}`), h('b', {}, p.metric.value)) : null,
      h('div', {}, h('small', {}, 'Profile link'), h('span', { class: 'url' }, `/vibe/p/${data.slug}`)),
    );
    let main;
    if (tab === 'story') main = h('div', {}, h('p', { class: 'kicker' }, 'Story'), h('p', {}, p.story || p.tagline || ''), p.primary_link ? h('p', {}, h('a', { href: p.primary_link.url, target: '_blank', rel: 'noopener' }, `${p.primary_link.label} ↗`)) : null);
    else if (tab === 'work') main = h('div', {}, h('p', { class: 'kicker' }, 'Featured work'), ...(p.featured?.length ? p.featured.map(f => h('div', { class: 'feat' }, h('div', { class: 'play' }, '▶'), h('div', {}, f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener' }, h('b', {}, f.title)) : h('b', {}, f.title), h('div', { class: 'muted' }, f.description || '')))) : [h('p', { class: 'muted' }, 'No featured work yet.')]));
    else if (tab === 'updates') {
      const supKey = `vt.support.${data.slug}`, pollKey = `vt.poll.${data.slug}`;
      const sups = (() => { try { return JSON.parse(localStorage.getItem(supKey) || '[]'); } catch { return []; } })();
      const pollVoted = localStorage.getItem(pollKey) || '';
      const noteIn = h('input', { placeholder: 'Add a supporter note (optional)…', style: 'flex:1;padding:6px 8px;border:1.5px solid #1F2630;border-radius:8px' });
      const amtSel = h('select', { style: 'padding:6px 8px;border:1.5px solid #1F2630;border-radius:8px' }, [5, 10, 25].map(v => h('option', { value: String(v) }, `🪙 ${v}`)));
      const supList = h('div', { style: 'margin-top:8px' });
      const paintSups = () => supList.replaceChildren(...(sups.length ? sups.slice(0, 6).map(s => h('p', { style: 'margin:4px 0;font-size:13px' }, h('b', {}, `🪙 ${s.amt}`), ' · ', s.note || 'Cheer for the builder!', h('span', { class: 'muted' }, ` · ${s.date}`))) : [h('p', { class: 'muted' }, 'Be the first coin supporter on this wall!')]));
      paintSups();
      const pollBox = h('div', { style: 'margin-top:12px;padding-top:10px;border-top:1px solid rgba(0,0,0,.1)' },
        h('p', { class: 'kicker' }, 'Visitor Poll · What should we build next?'),
        h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, ['Live Feature Demo', 'Mobile Companion', 'MCP Automation'].map(opt =>
          h('button', { class: `btn small${pollVoted === opt ? ' primary' : ''}`, onclick: () => { localStorage.setItem(pollKey, opt); toast(`Voted "${opt}"!`); renderTab(); } }, `${pollVoted === opt ? '✓ ' : ''}${opt}`))));
      main = h('div', {},
        h('p', { class: 'kicker' }, 'Updates & Supporters'),
        ...(p.updates?.length ? p.updates.map(u => h('p', {}, h('b', {}, u.date), ' · ', u.text)) : [h('p', { class: 'muted' }, 'Latest build live inside Vibe Tribe.')]),
        h('div', { style: 'margin-top:12px;padding:10px;background:#F7F3EA;border:2px solid #1F2630;border-radius:12px' },
          h('b', { style: 'display:block;margin-bottom:6px' }, 'Support this room (game coins)'),
          h('div', { class: 'row', style: 'gap:6px' }, amtSel, noteIn, h('button', { class: 'btn small primary', onclick: () => {
            const amt = Number(amtSel.value);
            if (!P.spend(amt)) return toast(`Need ${amt} coins in your wallet.`);
            sups.unshift({ amt, note: noteIn.value.trim(), date: new Date().toISOString().slice(0, 10) });
            localStorage.setItem(supKey, JSON.stringify(sups)); noteIn.value = ''; toast(`Donated 🪙 ${amt} to ${p.name}!`); paintSups();
          } }, 'Donate')), supList),
        pollBox);
    }
    else {
      const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
      const input = h('input', { placeholder: 'Leave a friendly note (280 characters)', maxlength: 280 });
      main = h('div', {}, h('p', { class: 'kicker' }, 'Guestbook'), opts.preview ? h('p', { class: 'muted' }, 'Guestbook is live after approval.') : h('form', { class: 'row', onsubmit: async (ev) => { ev.preventDefault(); if (!opts.signedIn) return toast('Sign in to sign the guestbook'); try { await post(`/api/public/rooms/${data.slug}/guestbook`, { body: input.value }); input.value = ''; load(); } catch (e) { toast(errText(e)); } } }, input, h('button', { class: 'btn small' }, 'Sign')), list);
      const load = async () => { if (opts.preview) return list.replaceChildren(); const rows = await get(`/api/public/rooms/${data.slug}/guestbook`).catch(() => []); list.replaceChildren(...(rows.length ? rows.map(r => h('p', {}, h('b', {}, r.display_name), ': ', r.body, h('span', { class: 'muted' }, ` · ${r.created_at.slice(0, 10)}`))) : [h('p', { class: 'muted' }, 'Be the first to sign.')])); };
      load();
    }
    tabBody.replaceChildren(main, glance);
  }
  for (const [id, label] of [['story', 'Story'], ['work', 'Featured work'], ['updates', 'Updates'], ['guestbook', 'Guestbook']]) tabs.append(h('button', { role: 'tab', 'data-tab': id, onclick: () => { tab = id; renderTab(); } }, label));
  tabs.append(h('span', { class: 'keys' }, 'Q / E to switch tabs'));

  const svgNS = 'http://www.w3.org/2000/svg';
  const makeOnAirBadge = () => {
    const wrap = h('span', { style: 'display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:99px;background:#1B2028;color:#FF5A65;border:1.5px solid #FF5A65;font:900 10.5px system-ui;letter-spacing:.08em;vertical-align:middle;margin-left:8px' }, '● ON AIR');
    wrap.animate([{ opacity: 0.72 }, { opacity: 1 }, { opacity: 0.72 }], { duration: 1300, iterations: Infinity });
    const s = document.createElementNS(svgNS, 'svg');
    s.setAttribute('viewBox', '0 0 42 14'); s.setAttribute('width', '42'); s.setAttribute('height', '14');
    const pl = document.createElementNS(svgNS, 'polyline');
    pl.setAttribute('points', '0,7 6,7 10,2 14,12 18,4 22,10 26,7 42,7');
    pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', '#72C6BD'); pl.setAttribute('stroke-width', '2');
    s.append(pl); wrap.append(s);
    return wrap;
  };
  const showQrModal = () => {
    const ov = h('div', { style: 'position:fixed;inset:0;z-index:80;background:rgba(16,21,29,.65);display:grid;place-items:center', onclick: (e) => { if (e.target === ov) ov.remove(); } },
      h('div', { style: 'background:#fff;border:3px solid #1F2630;border-radius:16px;padding:18px;text-align:center;max-width:290px;color:#1F2630' },
        h('h3', { style: 'margin:0 0 8px;font:900 15px system-ui' }, `${p.name} · Portfolio QR`),
        (() => { const d = document.createElement('div'); d.style.cssText = 'display:inline-block;border:2px solid #1F2630;border-radius:10px;overflow:hidden;line-height:0'; d.innerHTML = qrSvg(shareUrl, 200); return d; })(),
        h('p', { style: 'margin:8px 0;font:600 11.5px monospace;word-break:break-all' }, shareUrl),
        h('button', { class: 'btn small primary', onclick: () => { copy(shareUrl); ov.remove(); } }, 'Copy Link & Close')));
    document.body.append(ov);
  };

  const el = h('article', { class: 'profile', tabindex: '-1' },
    h('div', { class: 'pbar' },
      h('div', { class: 'crumbs' }, h('a', { onclick: () => opts.onClose?.() }, 'World map'), '›', h('span', {}, p.name)),
      h('span', { class: 'sp' }),
      opts.preview ? h('span', { class: 'tag gold' }, `Draft preview v${data.version ?? ''}`) : h('button', { class: 'btn small', onclick: () => {
        const key = 'vt.following'; const set = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
        if (set.has(data.slug)) { set.delete(data.slug); toast(`Unfollowed ${p.name}`); } else { set.add(data.slug); toast(`Following ${p.name}!`); }
        localStorage.setItem(key, JSON.stringify([...set]));
        const b = document.activeElement; if (b) b.textContent = set.has(data.slug) ? '✓ Following' : '+ Follow';
      } }, (() => { try { return new Set(JSON.parse(localStorage.getItem('vt.following') || '[]')).has(data.slug) ? '✓ Following' : '+ Follow'; } catch { return '+ Follow'; } })()),
      opts.preview ? null : h('button', { class: 'btn small', onclick: () => showQrModal() }, 'QR Code'),
      opts.preview ? null : h('button', { class: 'btn small', onclick: () => copy(`<iframe src="${shareUrl}" width="800" height="600" style="border:0;border-radius:12px"></iframe>`) }, 'Embed'),
      opts.preview ? null : h('button', { class: 'btn small', onclick: () => copy(shareUrl) }, 'Copy profile link'),
      opts.onClose ? h('button', { class: 'btn small icon-btn', 'aria-label': 'Close profile', onclick: () => opts.onClose() }, '✕') : null),
    h('div', { class: 'hero' },
      h('div', { class: 'copy' }, h('p', { class: 'kicker' }, p.category || 'Vibe Tribe room', (room.sign_text?.includes('ON AIR') || data.slug === 'tommyyipxyz') ? makeOnAirBadge() : null), h('h1', {}, p.headline || p.tagline || p.name), p.headline && p.tagline ? h('p', { class: 'muted', style: 'margin-top:10px' }, p.tagline) : null),
      art),
    h('div', { class: 'ident' },
      h('div', { class: 'avatar', style: `background:${AVATAR_BG(accent)}` }, (p.name || '?').trim()[0].toUpperCase()),
      h('div', { class: 'who' }, h('b', {}, p.name), h('div', { class: 'row', style: 'gap:6px;margin-top:4px' }, p.category ? h('span', { class: 'tag dark' }, p.category) : null, data.sample ? h('span', { class: 'tag sample' }, 'Sample profile') : null)),
      h('div', { class: 'acts' },
        p.primary_link ? h('a', { class: 'btn primary', href: p.primary_link.url, target: '_blank', rel: 'noopener' }, `${p.primary_link.label} ↗`) : null,
        p.contact ? h('a', { class: 'btn', href: p.contact.url, target: '_blank', rel: 'noopener' }, p.contact.label || 'Contact') : null,
        opts.onEnterRoom ? h('button', { class: 'btn', onclick: () => opts.onEnterRoom() }, 'Enter room') : null)),
    h('div', { class: 'votes' }, upBtn, voteMeter, downBtn),
    tabs, tabBody);

  // Building art: uploaded PNG if the room was made from an image, otherwise a live 3D render of the room JSON.
  if (data.image?.url) { art.append(h('img', { src: data.image.url, alt: `${p.name} room` })); }
  else if (opts.staticArt) {
    // Render once, keep the picture, free the WebGL context (admin shows several profiles at once).
    const holder = h('div', { style: 'position:absolute;left:-9999px;width:520px;height:360px' }); document.body.append(holder);
    queueMicrotask(() => { try { const v = mountRoomPreview(holder, data.content, { interactive: false }); requestAnimationFrame(() => requestAnimationFrame(() => { art.prepend(h('img', { src: v.snapshot(), alt: `${p.name} room (3D render)` })); v.dispose(); holder.remove(); })); } catch (e) { holder.remove(); console.warn('room render failed', e); } });
  }
  else queueMicrotask(() => { try { mountRoomPreview(art, data.content, { autoRotate: !opts.preview, interactive: false }); } catch (e) { console.warn('room preview failed', e); } });
  art.append(h('span', { class: 'cap' }, `${p.name}'s room`));

  el.addEventListener('keydown', (ev) => {
    if (ev.target.closest('input,textarea')) return;
    const order = ['story', 'work', 'updates', 'guestbook'];
    if (ev.key === 'q' || ev.key === 'Q') { tab = order[(order.indexOf(tab) + 3) % 4]; renderTab(); }
    if (ev.key === 'e' || ev.key === 'E') { tab = order[(order.indexOf(tab) + 1) % 4]; renderTab(); }
    if (ev.key === 'Escape') opts.onClose?.();
  });
  paintVotes(); renderTab();
  return el;
}
