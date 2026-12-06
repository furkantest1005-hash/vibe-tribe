// Fetch helpers shared by every page. Cookie session auth; JSON bodies (also our CSRF guard).
export class ApiError extends Error { constructor(status, body) { super(body?.message || `HTTP ${status}`); this.status = status; this.body = body; } }

export async function api(method, url, body, { raw = false, contentType } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (body instanceof Blob || body instanceof ArrayBuffer) { opts.body = body; opts.headers['content-type'] = contentType || 'application/octet-stream'; }
  else if (body !== undefined || method !== 'GET') { opts.body = JSON.stringify(body ?? {}); opts.headers['content-type'] = 'application/json'; }
  const res = await fetch(url, opts);
  if (raw) return res;
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}
export const get = (u) => api('GET', u);
export const post = (u, b) => api('POST', u, b);
export const put = (u, b) => api('PUT', u, b);
export const del = (u) => api('DELETE', u);

let wrap;
export function toast(msg, ms = 2600) {
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; wrap.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
export function errText(e) {
  if (e?.body?.errors?.length) return `${e.message}: ${e.body.errors.slice(0, 3).join(' · ')}${e.body.errors.length > 3 ? ' …' : ''}`;
  return e?.message || String(e);
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
/** replaceChildren that skips null/false (the DOM version would print "null"). */
export function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter(k => k != null && k !== false)); return el; }
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { const ta = h('textarea', {}, text); document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied'); }
}
