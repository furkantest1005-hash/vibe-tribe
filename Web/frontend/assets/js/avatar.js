// 2D portrait of the player's outfit (front view). The Unreal character uses the same outfit keys.
export const OUTFIT_OPTIONS = {
  hat: ['none', 'beanie', 'cap', 'bucket'],
  hair: ['cap', 'bob', 'spiky', 'bun'],
  top: ['hoodie', 'sweater', 'jacket', 'tee'],
  bottom: ['jeans', 'trousers', 'shorts'],
  shoes: ['sneakers', 'boots'],
  bag: ['shoulder', 'backpack', 'none'],
};
export const DEFAULT_OUTFIT = { hat: 'beanie', hair: 'cap', top: 'hoodie', bottom: 'jeans', shoes: 'sneakers', bag: 'shoulder', skin: '#F2C9A8', hair_color: '#1E1E24', hat_color: '#5DBB63', top_color: '#F3EEE2', bottom_color: '#4F79B5', shoes_color: '#7A5233', bag_color: '#6FB37A' };
export const SKIN_TONES = ['#F7D9C2', '#F2C9A8', '#D9A47E', '#B97D57', '#8C5A3C', '#5E3A26'];

const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))); return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`; };

export function avatarSvg(o = {}) {
  o = { ...DEFAULT_OUTFIT, ...o };
  const ink = '#1B2430', s = 'stroke="#1B2430" stroke-width="2.5" stroke-linejoin="round"';
  const legs = o.bottom === 'shorts'
    ? `<rect x="68" y="150" width="20" height="22" rx="4" fill="${o.bottom_color}" ${s}/><rect x="92" y="150" width="20" height="22" rx="4" fill="${o.bottom_color}" ${s}/><rect x="71" y="172" width="14" height="14" fill="${o.skin}" ${s}/><rect x="95" y="172" width="14" height="14" fill="${o.skin}" ${s}/>`
    : `<rect x="68" y="150" width="20" height="38" rx="4" fill="${o.bottom_color}" ${s}/><rect x="92" y="150" width="20" height="38" rx="4" fill="${o.bottom_color}" ${s}/>${o.bottom === 'jeans' ? `<path d="M73 158h10M97 158h10" stroke="${shade(o.bottom_color, 1.3)}" stroke-width="2"/>` : ''}`;
  const shoes = o.shoes === 'boots'
    ? `<rect x="64" y="182" width="26" height="16" rx="5" fill="${o.shoes_color}" ${s}/><rect x="90" y="182" width="26" height="16" rx="5" fill="${o.shoes_color}" ${s}/>`
    : `<ellipse cx="77" cy="192" rx="14" ry="7" fill="${o.shoes_color}" ${s}/><ellipse cx="103" cy="192" rx="14" ry="7" fill="${o.shoes_color}" ${s}/><path d="M66 194h22M92 194h22" stroke="#fff" stroke-width="2"/>`;
  const topShape = o.top === 'tee'
    ? `<path d="M62 106h56l8 18-12 4v26H66v-26l-12-4z" fill="${o.top_color}" ${s}/>`
    : `<path d="M60 104h60l6 50H54z" fill="${o.top_color}" ${s}/>`;
  const hood = o.top === 'hoodie' ? `<path d="M64 104c4-10 48-10 52 0-6 8-46 8-52 0z" fill="${shade(o.top_color, 0.92)}" ${s}/><path d="M86 110v14M94 110v14" stroke="${ink}" stroke-width="2"/>` : '';
  const zip = o.top === 'jacket' ? `<path d="M90 106v48" stroke="${ink}" stroke-width="2.5"/><rect x="66" y="128" width="12" height="8" fill="${shade(o.top_color, 0.85)}" ${s}/>` : '';
  const knit = o.top === 'sweater' ? `<path d="M58 146h64" stroke="${shade(o.top_color, 0.8)}" stroke-width="5"/><path d="M62 112h56" stroke="${shade(o.top_color, 0.85)}" stroke-width="3" stroke-dasharray="4 3"/>` : '';
  const arms = `<rect x="44" y="108" width="16" height="40" rx="7" fill="${o.top === 'tee' ? o.skin : o.top_color}" ${s}/><rect x="120" y="108" width="16" height="40" rx="7" fill="${o.top === 'tee' ? o.skin : o.top_color}" ${s}/><circle cx="52" cy="152" r="8" fill="${o.skin}" ${s}/><circle cx="128" cy="152" r="8" fill="${o.skin}" ${s}/>`;
  const bag = o.bag === 'shoulder' ? `<path d="M64 106L118 150" stroke="${shade(o.bag_color, 0.7)}" stroke-width="4"/><rect x="108" y="140" width="22" height="18" rx="3" fill="${o.bag_color}" ${s}/>`
    : o.bag === 'backpack' ? `<path d="M68 106v40M112 106v40" stroke="${shade(o.bag_color, 0.7)}" stroke-width="5"/>` : '';
  const hairBack = { cap: `<ellipse cx="90" cy="62" rx="44" ry="42" fill="${o.hair_color}" ${s}/>`, bob: `<path d="M44 66c0-34 92-34 92 0v24H44z" fill="${o.hair_color}" ${s}/>`, spiky: `<path d="M46 64l6-26 10 10 8-18 10 12 10-16 10 16 10-12 8 18 10-10 6 26z" fill="${o.hair_color}" ${s}/>`, bun: `<circle cx="90" cy="22" r="14" fill="${o.hair_color}" ${s}/><ellipse cx="90" cy="62" rx="44" ry="40" fill="${o.hair_color}" ${s}/>` }[o.hair];
  const face = `<ellipse cx="90" cy="70" rx="38" ry="36" fill="${o.skin}" ${s}/>
    <ellipse cx="76" cy="72" rx="6" ry="8" fill="${ink}"/><ellipse cx="104" cy="72" rx="6" ry="8" fill="${ink}"/><circle cx="78" cy="69" r="2" fill="#fff"/><circle cx="106" cy="69" r="2" fill="#fff"/>
    <ellipse cx="66" cy="84" rx="6" ry="4" fill="#F29A9A" opacity=".65"/><ellipse cx="114" cy="84" rx="6" ry="4" fill="#F29A9A" opacity=".65"/>
    <path d="M84 88q6 5 12 0" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  const fringe = o.hat === 'none' ? (o.hair === 'cap' || o.hair === 'bun' ? `<path d="M52 58c10-28 66-28 76 0-20-8-56-8-76 0z" fill="${o.hair_color}" ${s}/>` : o.hair === 'bob' ? `<path d="M52 60c8-26 68-26 76 0-14-4-24-10-38-10s-26 6-38 10z" fill="${o.hair_color}" ${s}/>` : '') : '';
  const hat = {
    none: '',
    beanie: `<path d="M50 58c0-36 80-36 80 0z" fill="${o.hat_color}" ${s}/><rect x="48" y="52" width="84" height="12" rx="5" fill="${shade(o.hat_color, 0.85)}" ${s}/><circle cx="90" cy="20" r="8" fill="${shade(o.hat_color, 1.15)}" ${s}/>`,
    cap: `<path d="M52 56c0-30 76-30 76 0z" fill="${o.hat_color}" ${s}/><path d="M86 52h52l-4 8H86z" fill="${shade(o.hat_color, 0.85)}" ${s}/>`,
    bucket: `<path d="M56 54c2-28 66-28 68 0z" fill="${o.hat_color}" ${s}/><path d="M42 58h96l-8 8H50z" fill="${shade(o.hat_color, 0.85)}" ${s}/>`,
  }[o.hat];
  return `<svg viewBox="0 0 180 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Avatar preview">
    <ellipse cx="90" cy="200" rx="46" ry="7" fill="#1B2430" opacity=".18"/>
    ${o.bag === 'backpack' ? `<rect x="58" y="110" width="64" height="40" rx="8" fill="${o.bag_color}" ${s}/>` : ''}
    ${legs}${shoes}${arms}${topShape}${knit}${zip}${hood}${bag}${hairBack}${face}${fringe}${hat}
  </svg>`;
}
