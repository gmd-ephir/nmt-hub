import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('public/diagrams');
fs.mkdirSync(OUT, { recursive: true });

const W = 440;
const H = 260;

const wrap = (body, w = W, h = H, title = 'Діаграма НМТ') => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}" font-family="'DM Sans', 'Segoe UI', Arial, sans-serif">
  <rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="#FFFFFF"/>
  ${body}
</svg>
`;

const save = (name, svg) => fs.writeFileSync(path.join(OUT, name), svg, 'utf8');

const bottomBadge = (text, y = 240, w = 396) => `
  <rect x="${(W - w) / 2}" y="${y}" width="${w}" height="24" rx="6" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.2"/>
  <text x="${W / 2}" y="${y + 16}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">${text}</text>
`;

const gridBg = (x0, y0, gw, gh, step = 24) => {
  let lines = '';
  for (let x = x0; x <= x0 + gw; x += step) {
    lines += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + gh}" stroke="#E2E8F0" stroke-width="1"/>`;
  }
  for (let y = y0; y <= y0 + gh; y += step) {
    lines += `<line x1="${x0}" y1="${y}" x2="${x0 + gw}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
  }
  return lines;
};

// ===========================================================================
// 2025_session1
// ===========================================================================

// 1) Temperature curve T(t) over 24 hours; T <= 10 on [0;7] and [22;24] => 9 h
function draw2025S1Q1(ann) {
  const x0 = 52, y0 = 204, gw = 360, gh = 144;
  const maxT = 20;
  const px = (t) => x0 + (t / 24) * gw;
  const py = (T) => y0 - (T / maxT) * gh;
  const pts = [
    [0, 6], [2, 5], [4, 6], [6, 8], [7, 10], [9, 13], [12, 17],
    [14, 18], [16, 17], [18, 15], [20, 12], [22, 10], [24, 8],
  ];
  const d = pts.map(([t, T], i) => `${i === 0 ? 'M' : 'L'} ${px(t).toFixed(1)},${py(T).toFixed(1)}`).join(' ');
  const y10 = py(10);
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Температура повітря T (°C) упродовж доби</text>
    <text x="22" y="40" font-size="11" fill="#64748B">Час доби t (год): від 0 до 24</text>
    ${ann ? `<rect x="${px(0)}" y="${y10}" width="${px(7) - px(0)}" height="${y0 - y10}" fill="#DCFCE7" opacity="0.7"/>` : ''}
    ${ann ? `<rect x="${px(22)}" y="${y10}" width="${px(24) - px(22)}" height="${y0 - y10}" fill="#DCFCE7" opacity="0.7"/>` : ''}
  `;
  for (let T = 0; T <= 20; T += 5) {
    s += `<line x1="${x0}" y1="${py(T)}" x2="${x0 + gw}" y2="${py(T)}" stroke="${T === 10 && ann ? '#DC2626' : '#E2E8F0'}" stroke-dasharray="${T === 10 && ann ? '5,4' : '3,3'}" stroke-width="${T === 10 && ann ? 1.8 : 1}"/>`;
    s += `<text x="${x0 - 8}" y="${py(T) + 4}" font-size="10" text-anchor="end" fill="${T === 10 && ann ? '#DC2626' : '#64748B'}" font-weight="${T === 10 && ann ? 700 : 400}">${T}</text>`;
  }
  for (let t = 0; t <= 24; t += 2) {
    s += `<line x1="${px(t)}" y1="${y0 - gh}" x2="${px(t)}" y2="${y0}" stroke="#F1F5F9" stroke-width="1"/>`;
    s += `<text x="${px(t)}" y="${y0 + 15}" font-size="9.5" text-anchor="middle" fill="#475569">${t}</text>`;
  }
  s += `
    <line x1="${x0}" y1="${y0 - gh}" x2="${x0}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + gw}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <path d="${d}" fill="none" stroke="#1D4ED8" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
  `;
  if (ann) {
    s += `<circle cx="${px(7)}" cy="${y10}" r="4.5" fill="#DC2626" stroke="#FFFFFF" stroke-width="1.5"/>`;
    s += `<circle cx="${px(22)}" cy="${y10}" r="4.5" fill="#DC2626" stroke="#FFFFFF" stroke-width="1.5"/>`;
    s += `<text x="${px(7)}" y="${y10 - 9}" font-size="10" font-weight="700" text-anchor="middle" fill="#B91C1C">t = 7</text>`;
    s += `<text x="${px(22)}" y="${y10 - 9}" font-size="10" font-weight="700" text-anchor="middle" fill="#B91C1C">t = 22</text>`;
    s += `<text x="${px(3.5)}" y="${y0 - 10}" font-size="10" font-weight="700" text-anchor="middle" fill="#166534">7 год</text>`;
    s += `<text x="${px(23)}" y="${y0 - 10}" font-size="9.5" font-weight="700" text-anchor="middle" fill="#166534">2 год</text>`;
    s += bottomBadge('T ≤ 10 °C: [0; 7] та [22; 24] → 7 + 2 = 9 год (варіант Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Графік температури повітря за добу');
}
save('2025_s1_q1_clean.svg', draw2025S1Q1(false));
save('2025_s1_q1_ann.svg', draw2025S1Q1(true));

// 2) Circle divided by radii OA, OB, OC into 3 equal sectors
function draw2025S1Q2(ann) {
  const cx = 220, cy = 128, r = 82;
  const pt = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const [ax, ay] = pt(-90);
  const [bx, by] = pt(30);
  const [cxp, cyp] = pt(150);
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Емблема: 3 рівні сектори</text>
    ${ann ? `<path d="M ${cx},${cy} L ${ax},${ay} A ${r},${r} 0 0 1 ${bx},${by} Z" fill="#DBEAFE" opacity="0.8"/>` : ''}
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0F172A" stroke-width="2.4"/>
    <line x1="${cx}" y1="${cy}" x2="${ax}" y2="${ay}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${cx}" y1="${cy}" x2="${bx}" y2="${by}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${cx}" y1="${cy}" x2="${cxp}" y2="${cyp}" stroke="#0F172A" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="3.5" fill="#0F172A"/>
    <text x="${cx - 16}" y="${cy + 16}" font-size="13" font-weight="700" fill="#0F172A">O</text>
    <text x="${ax - 4}" y="${ay - 8}" font-size="13" font-weight="700" fill="#0F172A">A</text>
    <text x="${bx + 8}" y="${by + 6}" font-size="13" font-weight="700" fill="#0F172A">B</text>
    <text x="${cxp - 18}" y="${cyp + 6}" font-size="13" font-weight="700" fill="#0F172A">C</text>
  `;
  if (ann) {
    s += `<path d="M ${cx},${cy - 24} A 24,24 0 0 1 ${cx + 20.8},${cy + 12}" fill="none" stroke="#1D4ED8" stroke-width="2.2"/>`;
    s += `<text x="${cx + 34}" y="${cy - 18}" font-size="12" font-weight="700" fill="#1D4ED8">120°</text>`;
    s += bottomBadge('∠AOB = 360° : 3 = 120° (варіант Г)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Коло з трьома рівними секторами');
}
save('2025_s1_q2_clean.svg', draw2025S1Q2(false));
save('2025_s1_q2_ann.svg', draw2025S1Q2(true));

// 5) Triangular pyramid SABC, plane through S parallel to (ABC)
function draw2025S1Q5(ann) {
  const S = [215, 58], A = [115, 190], B = [325, 190], C = [255, 145];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Трикутна піраміда SABC</text>
    ${ann ? `<polygon points="105,78 335,78 300,40 140,40" fill="#DBEAFE" fill-opacity="0.55" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3"/>` : ''}
    <polygon points="${A} ${B} ${C}" fill="#F1F5F9" fill-opacity="0.65" stroke="none"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${B[0]}" y1="${B[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.6" stroke-dasharray="5,4"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.6" stroke-dasharray="5,4"/>
    <line x1="${S[0]}" y1="${S[1]}" x2="${A[0]}" y2="${A[1]}" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${S[0]}" y1="${S[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${S[0]}" y1="${S[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.6" stroke-dasharray="5,4"/>
    <circle cx="${S[0]}" cy="${S[1]}" r="3.5" fill="${ann ? '#1D4ED8' : '#0F172A'}"/>
    <text x="${S[0] - 4}" y="${S[1] - 10}" font-size="13" font-weight="700" fill="${ann ? '#1D4ED8' : '#0F172A'}">S</text>
    <text x="${A[0] - 16}" y="${A[1] + 5}" font-size="13" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] + 8}" y="${B[1] + 5}" font-size="13" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="13" font-weight="700" fill="#475569">C</text>
  `;
  if (ann) {
    s += `<text x="312" y="54" font-size="11" font-weight="700" fill="#1D4ED8">α ∥ (ABC)</text>`;
    s += bottomBadge('Через точку S поза (ABC) — лише одну площину α ∥ (ABC) (Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Трикутна піраміда SABC');
}
save('2025_s1_q5_clean.svg', draw2025S1Q5(false));
save('2025_s1_q5_ann.svg', draw2025S1Q5(true));

// 6) Shift y = f(x) left by 2 units => y = f(x + 2)
function draw2025S1Q6(ann) {
  const panel = (ox, label, shift, hi) => {
    const gw = 168, gh = 144, y0 = 62;
    const cx = ox + 84, cy = y0 + 82;
    const unit = 20;
    let p = '';
    for (let u = -2.2; u <= 2.2; u += 0.1) {
      const x = cx + (u + shift) * unit;
      const y = cy - (Math.sin(u * 1.1) * 1.2 + u * u * 0.28 - 0.8) * unit;
      if (x >= ox + 4 && x <= ox + gw - 4 && y >= y0 + 4 && y <= y0 + gh - 4) {
        p += `${p ? 'L' : 'M'} ${x.toFixed(1)},${y.toFixed(1)} `;
      }
    }
    const vx = cx + shift * unit;
    const vy = cy - (-0.8) * unit;
    return `
      ${gridBg(ox, y0, gw, gh, 20)}
      <rect x="${ox}" y="${y0}" width="${gw}" height="${gh}" fill="none" stroke="#CBD5E1" stroke-width="1"/>
      <line x1="${ox}" y1="${cy}" x2="${ox + gw}" y2="${cy}" stroke="#334155" stroke-width="1.3"/>
      <line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y0 + gh}" stroke="#334155" stroke-width="1.3"/>
      <text x="${ox + gw - 8}" y="${cy - 5}" font-size="10" fill="#334155">x</text>
      <text x="${cx + 5}" y="${y0 + 11}" font-size="10" fill="#334155">y</text>
      <text x="${cx + unit - 3}" y="${cy + 12}" font-size="9" fill="#64748B">1</text>
      <path d="${p}" fill="none" stroke="${hi ? '#1D4ED8' : '#0F172A'}" stroke-width="2.4"/>
      <circle cx="${vx}" cy="${vy}" r="3.5" fill="${hi ? '#DC2626' : '#0F172A'}"/>
      <text x="${ox + gw / 2}" y="${y0 + gh + 16}" font-size="11" font-weight="700" text-anchor="middle" fill="${hi ? '#1D4ED8' : '#334155'}">${label}</text>
    `;
  };
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Паралельне перенесення графіка y = f(x)</text>
    <text x="22" y="40" font-size="11" fill="#64748B">Зсув на 2 одиниці ліворуч уздовж осі Ox</text>
    ${panel(28, 'Рис. 1: y = f(x)', 0, false)}
    ${panel(244, 'Рис. 2: y = ?', -2, ann)}
    <line x1="202" y1="134" x2="236" y2="134" stroke="#64748B" stroke-width="2" marker-end="none"/>
    <polygon points="236,134 228,129 228,139" fill="#64748B"/>
  `;
  if (ann) {
    s += `<text x="219" y="124" font-size="10" font-weight="700" text-anchor="middle" fill="#DC2626">← −2</text>`;
    s += bottomBadge('Зсув ліворуч на 2 од. ⇔ y = f(x + 2) (варіант Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Паралельне перенесення графіка функції');
}
save('2025_s1_q6_clean.svg', draw2025S1Q6(false));
save('2025_s1_q6_ann.svg', draw2025S1Q6(true));

// 15) Isosceles trapezoid ABCD, O mid AD, ∠AOB=45°, AD:BC=5:2, AD=b
function draw2025S1Q15(ann) {
  const A = [70, 195], D = [370, 195], B = [160, 105], C = [280, 105];
  const O = [220, 195], H = [160, 195];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Рівнобічна трапеція ABCD (O — середина AD)</text>
    <polygon points="${A} ${B} ${C} ${D}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.3"/>
    <line x1="${O[0]}" y1="${O[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${ann ? '#1D4ED8' : '#334155'}" stroke-width="2"/>
    <line x1="${O[0]}" y1="${O[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.4" stroke-dasharray="4,4"/>
    ${ann ? `<line x1="${B[0]}" y1="${B[1]}" x2="${H[0]}" y2="${H[1]}" stroke="#DC2626" stroke-width="2" stroke-dasharray="5,3"/>
    <rect x="${H[0]}" y="${H[1] - 10}" width="10" height="10" fill="none" stroke="#DC2626" stroke-width="1.3"/>
    <text x="${H[0] - 5}" y="${H[1] + 16}" font-size="11" font-weight="700" fill="#DC2626">H</text>
    <text x="${H[0] - 18}" y="152" font-size="11" font-weight="700" fill="#DC2626">h = b/5</text>` : ''}
    <path d="M ${O[0] - 26},${O[1]} A 26,26 0 0 1 ${O[0] - 18},${O[1] - 18}" fill="none" stroke="#B45309" stroke-width="1.8"/>
    <text x="${O[0] - 46}" y="${O[1] - 14}" font-size="11" font-weight="700" fill="#B45309">45°</text>
    <circle cx="${O[0]}" cy="${O[1]}" r="3.5" fill="#0F172A"/>
    <text x="${A[0] - 15}" y="${A[1] + 6}" font-size="13" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 6}" font-size="13" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 6}" font-size="13" font-weight="700" fill="#0F172A">C</text>
    <text x="${D[0] + 7}" y="${D[1] + 6}" font-size="13" font-weight="700" fill="#0F172A">D</text>
    <text x="${O[0] - 4}" y="${O[1] + 16}" font-size="12" font-weight="700" fill="#0F172A">O</text>
    <text x="220" y="96" font-size="11" text-anchor="middle" fill="#475569">BC = 2b/5</text>
    <text x="220" y="216" font-size="11" text-anchor="middle" fill="#475569">AD = b</text>
  `;
  if (ann) {
    s += bottomBadge('OH = AO − AH = b/2 − 3b/10 = b/5 = h ⇒ S = (7b/10)·(b/5) = 7b²/50 (А)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Рівнобічна трапеція ABCD');
}
save('2025_s1_q15_clean.svg', draw2025S1Q15(false));
save('2025_s1_q15_ann.svg', draw2025S1Q15(true));

// 18) Rectangle ABKM split into square ABCD (side 10) + CKMD (CK=24, CM=26)
function draw2025S1Q18(ann) {
  // scale: 1 cm = 9 px => AB=90, CK=216
  const x0 = 64, y0 = 96, sq = 90, ck = 216;
  const A = [x0, y0 + sq], B = [x0, y0], C = [x0 + sq, y0], D = [x0 + sq, y0 + sq];
  const K = [x0 + sq + ck, y0], M = [x0 + sq + ck, y0 + sq];
  const O = [x0 + sq / 2, y0 + sq / 2], O1 = [x0 + (sq + ck) / 2, y0 + sq / 2];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Прямокутник ABKM = квадрат ABCD + CKMD</text>
    <rect x="${B[0]}" y="${B[1]}" width="${sq}" height="${sq}" fill="#EFF6FF" stroke="#0F172A" stroke-width="2.2"/>
    <rect x="${C[0]}" y="${C[1]}" width="${ck}" height="${sq}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${C[0]}" y1="${C[1]}" x2="${M[0]}" y2="${M[1]}" stroke="${ann ? '#DC2626' : '#334155'}" stroke-width="2"/>
    <text x="${(C[0] + M[0]) / 2}" y="${(C[1] + M[1]) / 2 - 8}" font-size="11" font-weight="700" fill="${ann ? '#DC2626' : '#334155'}" text-anchor="middle">26 см</text>
    ${ann ? `
      <line x1="${A[0]}" y1="${A[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.2" stroke-dasharray="4,3"/>
      <line x1="${B[0]}" y1="${B[1]}" x2="${D[0]}" y2="${D[1]}" stroke="#64748B" stroke-width="1.2" stroke-dasharray="4,3"/>
      <line x1="${B[0]}" y1="${B[1]}" x2="${M[0]}" y2="${M[1]}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4,3"/>
      <line x1="${A[0]}" y1="${A[1]}" x2="${K[0]}" y2="${K[1]}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4,3"/>
      <line x1="${O[0]}" y1="${O[1]}" x2="${O1[0]}" y2="${O1[1]}" stroke="#1D4ED8" stroke-width="2.5"/>
      <circle cx="${O[0]}" cy="${O[1]}" r="3.5" fill="#1D4ED8"/>
      <circle cx="${O1[0]}" cy="${O1[1]}" r="3.5" fill="#1D4ED8"/>
      <text x="${(O[0] + O1[0]) / 2}" y="${O[1] - 8}" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">OO₁ = 12 см</text>
      <text x="${x0 - 20}" y="${y0 + sq / 2 + 4}" font-size="11" font-weight="700" fill="#1D4ED8">10</text>
      <text x="${(C[0] + K[0]) / 2}" y="${y0 - 10}" font-size="11" font-weight="700" text-anchor="middle" fill="#0F172A">CK = 24 см</text>
    ` : `<text x="${x0 - 26}" y="${y0 + sq / 2 + 4}" font-size="10.5" fill="#475569">P=40</text>`}
    <text x="${A[0] - 12}" y="${A[1] + 15}" font-size="12.5" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] - 12}" y="${B[1] - 6}" font-size="12.5" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] - 4}" y="${C[1] - 6}" font-size="12.5" font-weight="700" fill="#0F172A">C</text>
    <text x="${D[0] - 4}" y="${D[1] + 15}" font-size="12.5" font-weight="700" fill="#0F172A">D</text>
    <text x="${K[0] + 6}" y="${K[1] - 4}" font-size="12.5" font-weight="700" fill="#0F172A">K</text>
    <text x="${M[0] + 6}" y="${M[1] + 15}" font-size="12.5" font-weight="700" fill="#0F172A">M</text>
  `;
  if (ann) {
    s += bottomBadge('AB = 10 см (В) · CK = √(26²−10²) = 24 см (Г) · OO₁ = 12 см (Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Прямокутник ABKM із квадратом ABCD');
}
save('2025_s1_q18_clean.svg', draw2025S1Q18(false));
save('2025_s1_q18_ann.svg', draw2025S1Q18(true));

// ===========================================================================
// 2025_session2
// ===========================================================================

// 1) Bar chart: preparation duration >= 2h (2h=4, 2.5h=5, 3h=2, 3.5h=1, 4h=1 => 13)
function draw2025S2Q1(ann) {
  const bars = [
    { label: '0,5 год', v: 2, hi: false },
    { label: '1 год', v: 3, hi: false },
    { label: '1,5 год', v: 4, hi: false },
    { label: '2 год', v: 4, hi: true },
    { label: '2,5 год', v: 5, hi: true },
    { label: '3 год', v: 2, hi: true },
    { label: '3,5 год', v: 1, hi: true },
    { label: '4 год', v: 1, hi: true },
  ];
  const x0 = 46, y0 = 204, gw = 372, gh = 136;
  const maxV = 6;
  const slot = gw / bars.length;
  const bw = 28;
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Тривалість підготовки учнів до контрольної</text>
    <text x="22" y="40" font-size="11" fill="#64748B">Кількість учнів за часом підготовки</text>
    <line x1="${x0}" y1="${y0 - gh}" x2="${x0}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + gw}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
  `;
  for (let v = 1; v <= 6; v++) {
    const y = y0 - (v / maxV) * gh;
    s += `<line x1="${x0}" y1="${y}" x2="${x0 + gw}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3,3" stroke-width="1"/>`;
    s += `<text x="${x0 - 8}" y="${y + 4}" font-size="10" text-anchor="end" fill="#64748B">${v}</text>`;
  }
  bars.forEach((b, i) => {
    const cx = x0 + slot * i + slot / 2;
    const bh = (b.v / maxV) * gh;
    const fill = ann ? (b.hi ? '#1D4ED8' : '#CBD5E1') : '#93C5FD';
    const stroke = ann ? (b.hi ? '#1E3A8A' : '#94A3B8') : '#3B82F6';
    s += `<rect x="${cx - bw / 2}" y="${y0 - bh}" width="${bw}" height="${bh}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    if (ann && b.hi) {
      s += `<text x="${cx}" y="${y0 - bh - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">${b.v}</text>`;
    }
    s += `<text x="${cx}" y="${y0 + 15}" font-size="9" text-anchor="middle" fill="#334155">${b.label}</text>`;
  });
  if (ann) {
    s += bottomBadge('≥ 2 год: 4 + 5 + 2 + 1 + 1 = 13 учнів (варіант Г)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Діаграма тривалості підготовки учнів');
}
save('2025_s2_q1_clean.svg', draw2025S2Q1(false));
save('2025_s2_q1_ann.svg', draw2025S2Q1(true));

// 2) Parallelogram ABCD with diagonal AC, ∠CAD=18°, ∠ACD=43°
function draw2025S2Q2(ann) {
  const A = [76, 194], D = [312, 194], C = [364, 88], B = [128, 88];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Паралелограм ABCD з діагоналлю AC</text>
    <polygon points="${A} ${B} ${C} ${D}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.3"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${C[0]}" y2="${C[1]}" stroke="${ann ? '#1D4ED8' : '#0F172A'}" stroke-width="2"/>
    <text x="${A[0] + 42}" y="${A[1] - 6}" font-size="11.5" font-weight="700" fill="#B45309">18°</text>
    <text x="${C[0] - 46}" y="${C[1] + 22}" font-size="11.5" font-weight="700" fill="#B45309">43°</text>
    ${ann ? `<text x="${B[0] + 28}" y="${B[1] + 24}" font-size="11.5" font-weight="700" fill="#1D4ED8">∠BAC = 43°</text>` : ''}
    <text x="${A[0] - 16}" y="${A[1] + 6}" font-size="13" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 6}" font-size="13" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] + 8}" y="${C[1] - 6}" font-size="13" font-weight="700" fill="#0F172A">C</text>
    <text x="${D[0] + 8}" y="${D[1] + 6}" font-size="13" font-weight="700" fill="#0F172A">D</text>
  `;
  if (ann) {
    s += bottomBadge('∠BAC = ∠ACD = 43° ⇒ ∠BAD = 18° + 43° = 61° (А)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Паралелограм ABCD з діагоналлю AC');
}
save('2025_s2_q2_clean.svg', draw2025S2Q2(false));
save('2025_s2_q2_ann.svg', draw2025S2Q2(true));

// 5) Cube ABCDA1B1C1D1, faces parallel to edge AB
function draw2025S2Q5(ann) {
  const A = [145, 195], B = [265, 195], C = [310, 155], D = [190, 155];
  const dy = -92;
  const A1 = [A[0], A[1] + dy], B1 = [B[0], B[1] + dy], C1 = [C[0], C[1] + dy], D1 = [D[0], D[1] + dy];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Куб ABCDA₁B₁C₁D₁</text>
    ${ann ? `
      <polygon points="${A1} ${B1} ${C1} ${D1}" fill="#DBEAFE" fill-opacity="0.72" stroke="#1D4ED8" stroke-width="1.6"/>
      <polygon points="${D} ${C} ${C1} ${D1}" fill="#DCFCE7" fill-opacity="0.6" stroke="#15803D" stroke-width="1.6"/>
    ` : ''}
    <line x1="${A[0]}" y1="${A[1]}" x2="${D[0]}" y2="${D[1]}" stroke="#64748B" stroke-width="1.5" stroke-dasharray="5,4"/>
    <line x1="${D[0]}" y1="${D[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#64748B" stroke-width="1.5" stroke-dasharray="5,4"/>
    <line x1="${D[0]}" y1="${D[1]}" x2="${D1[0]}" y2="${D1[1]}" stroke="#64748B" stroke-width="1.5" stroke-dasharray="5,4"/>
    <polygon points="${A} ${B} ${B1} ${A1}" fill="none" stroke="#0F172A" stroke-width="2.1"/>
    <polyline points="${B[0]},${B[1]} ${C[0]},${C[1]} ${C1[0]},${C1[1]} ${B1[0]},${B1[1]}" fill="none" stroke="#0F172A" stroke-width="2.1"/>
    <polyline points="${A1[0]},${A1[1]} ${D1[0]},${D1[1]} ${C1[0]},${C1[1]}" fill="none" stroke="#0F172A" stroke-width="2.1"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${ann ? '#DC2626' : '#0F172A'}" stroke-width="${ann ? 3.2 : 2.1}"/>
    <text x="${A[0] - 14}" y="${A[1] + 6}" font-size="12" font-weight="700">A</text>
    <text x="${B[0] + 6}" y="${B[1] + 6}" font-size="12" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 4}" font-size="12" font-weight="700">C</text>
    <text x="${D[0] - 14}" y="${D[1] + 4}" font-size="12" font-weight="700" fill="#475569">D</text>
    <text x="${A1[0] - 18}" y="${A1[1] - 4}" font-size="12" font-weight="700">A₁</text>
    <text x="${B1[0] + 5}" y="${B1[1] + 3}" font-size="12" font-weight="700">B₁</text>
    <text x="${C1[0] + 6}" y="${C1[1] - 4}" font-size="12" font-weight="700">C₁</text>
    <text x="${D1[0] - 14}" y="${D1[1] - 6}" font-size="12" font-weight="700">D₁</text>
  `;
  if (ann) {
    s += bottomBadge('Площини, паралельні AB: (A₁B₁C₁) та (CDD₁) → лише дві (В)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Куб ABCDA1B1C1D1');
}
save('2025_s2_q5_clean.svg', draw2025S2Q5(false));
save('2025_s2_q5_ann.svg', draw2025S2Q5(true));

// 8) Two externally tangent spheres O1(1;-4;10) and O2(7;4;-14)
function draw2025S2Q8(ann) {
  const c1 = [152, 134], r1 = 48, c2 = [278, 134], r2 = 78;
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Зовнішній дотик двох куль (O₁ та O₂)</text>
    <circle cx="${c1[0]}" cy="${c1[1]}" r="${r1}" fill="#EFF6FF" stroke="#0F172A" stroke-width="2"/>
    <ellipse cx="${c1[0]}" cy="${c1[1]}" rx="${r1}" ry="14" fill="none" stroke="#64748B" stroke-dasharray="4,3" stroke-width="1.2"/>
    <circle cx="${c2[0]}" cy="${c2[1]}" r="${r2}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
    <ellipse cx="${c2[0]}" cy="${c2[1]}" rx="${r2}" ry="22" fill="none" stroke="#64748B" stroke-dasharray="4,3" stroke-width="1.2"/>
    <line x1="${c1[0]}" y1="${c1[1]}" x2="${c2[0]}" y2="${c2[1]}" stroke="${ann ? '#DC2626' : '#334155'}" stroke-width="2.2"/>
    <circle cx="${c1[0]}" cy="${c1[1]}" r="3.5" fill="#0F172A"/>
    <circle cx="${c2[0]}" cy="${c2[1]}" r="3.5" fill="#0F172A"/>
    <circle cx="${c1[0] + r1}" cy="${c1[1]}" r="3" fill="${ann ? '#1D4ED8' : '#0F172A'}"/>
    <text x="${c1[0] - 8}" y="${c1[1] - 10}" font-size="12" font-weight="700">O₁</text>
    <text x="${c2[0] - 4}" y="${c2[1] - 10}" font-size="12" font-weight="700">O₂</text>
    <text x="${c1[0] + r1 / 2}" y="${c1[1] + 18}" font-size="11" text-anchor="middle" fill="#1D4ED8" font-weight="700">r</text>
    <text x="${c2[0] - r2 / 2}" y="${c2[1] + 18}" font-size="11" text-anchor="middle" fill="#1D4ED8" font-weight="700">R</text>
  `;
  if (ann) {
    s += bottomBadge('O₁O₂ = √(6² + 8² + 24²) = 26 = R + r, R > 13 ⇒ R = 17 (Д)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Зовнішній дотик двох куль');
}
save('2025_s2_q8_clean.svg', draw2025S2Q8(false));
save('2025_s2_q8_ann.svg', draw2025S2Q8(true));

// 15) Rectangle ABCD, K on AD, ∠BKC=90°, ∠ABK=30°, KC=6√3
function draw2025S2Q15(ann) {
  const B = [80, 96], C = [360, 96], A = [80, 200], D = [360, 200];
  const K = [150, 200];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Прямокутник ABCD (∠BKC = 90°)</text>
    <rect x="${B[0]}" y="${B[1]}" width="280" height="104" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${B[0]}" y1="${B[1]}" x2="${K[0]}" y2="${K[1]}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${C[0]}" y1="${C[1]}" x2="${K[0]}" y2="${K[1]}" stroke="${ann ? '#DC2626' : '#0F172A'}" stroke-width="2"/>
    <polyline points="${K[0] - 8},${K[1] - 10} ${K[0] + 2},${K[1] - 18} ${K[0] + 12},${K[1] - 9}" fill="none" stroke="#1D4ED8" stroke-width="1.6"/>
    <text x="${B[0] + 14}" y="${B[1] + 44}" font-size="11" font-weight="700" fill="#B45309">30°</text>
    <text x="262" y="160" font-size="11.5" font-weight="700" fill="${ann ? '#DC2626' : '#334155'}">6√3</text>
    ${ann ? `
      <text x="${B[0] + 46}" y="${B[1] + 20}" font-size="11" font-weight="700" fill="#1D4ED8">60°</text>
      <text x="${C[0] - 58}" y="${C[1] + 20}" font-size="11" font-weight="700" fill="#1D4ED8">30°</text>
      <text x="220" y="86" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">BC = 12</text>
      <text x="${D[0] + 10}" y="152" font-size="11" font-weight="700" fill="#1D4ED8">3√3</text>
    ` : ''}
    <text x="${A[0] - 14}" y="${A[1] + 6}" font-size="13" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="13" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="13" font-weight="700">D</text>
    <text x="${K[0] - 4}" y="${K[1] + 16}" font-size="13" font-weight="700">K</text>
  `;
  if (ann) {
    s += bottomBadge('BC = KC / cos 30° = 12, CD = 3√3 ⇒ P = 24 + 6√3 (В)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Прямокутник ABCD з точкою K');
}
save('2025_s2_q15_clean.svg', draw2025S2Q15(false));
save('2025_s2_q15_ann.svg', draw2025S2Q15(true));

// 18) Square ABCD, K on BC (KC=4), M mid AK, line NP || BC through M (NM=6)
function draw2025S2Q18(ann) {
  const x0 = 148, y0 = 66, side = 144;
  // scale: 16 cm -> 144 px (9 px/cm), BK=12->108, KC=4->36, NM=6->54, MP=10->90
  const A = [x0, y0 + side], B = [x0, y0], C = [x0 + side, y0], D = [x0 + side, y0 + side];
  const K = [x0 + 108, y0];
  const N = [x0, y0 + side / 2], M = [x0 + 54, y0 + side / 2], P = [x0 + side, y0 + side / 2];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Квадрат ABCD (M — середина AK, NP ∥ BC)</text>
    <rect x="${B[0]}" y="${B[1]}" width="${side}" height="${side}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${K[0]}" y2="${K[1]}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${N[0]}" y1="${N[1]}" x2="${P[0]}" y2="${P[1]}" stroke="${ann ? '#1D4ED8' : '#334155'}" stroke-width="2" stroke-dasharray="5,3"/>
    <circle cx="${M[0]}" cy="${M[1]}" r="3.5" fill="#1D4ED8"/>
    <text x="${(N[0] + M[0]) / 2}" y="${N[1] - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">6</text>
    <text x="${(K[0] + C[0]) / 2}" y="${K[1] - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="#B45309">4</text>
    ${ann ? `
      <text x="${(B[0] + K[0]) / 2}" y="${B[1] - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">BK = 12</text>
      <text x="${(M[0] + P[0]) / 2}" y="${M[1] + 15}" font-size="11" font-weight="700" text-anchor="middle" fill="#15803D">MP = 10</text>
      <text x="${x0 - 20}" y="${y0 + side / 2 + 4}" font-size="11" font-weight="700" fill="#1D4ED8">16</text>
    ` : ''}
    <text x="${A[0] - 14}" y="${A[1] + 14}" font-size="12.5" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="12.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="12.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 14}" font-size="12.5" font-weight="700">D</text>
    <text x="${K[0] - 4}" y="${K[1] - 6}" font-size="12" font-weight="700">K</text>
    <text x="${N[0] - 14}" y="${N[1] + 4}" font-size="12" font-weight="700">N</text>
    <text x="${M[0] + 4}" y="${M[1] - 7}" font-size="12" font-weight="700" fill="#1D4ED8">M</text>
    <text x="${P[0] + 6}" y="${P[1] + 4}" font-size="12" font-weight="700">P</text>
  `;
  if (ann) {
    s += bottomBadge('AB = 12 + 4 = 16 (В) · MP = (4 + 16)/2 = 10 (А) · AK = 20 (Г)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Квадрат ABCD із середньою лінією');
}
save('2025_s2_q18_clean.svg', draw2025S2Q18(false));
save('2025_s2_q18_ann.svg', draw2025S2Q18(true));

// ===========================================================================
// 2024_session1
// ===========================================================================

// 1) Dust density curve decreasing on [0;4] and [15;24] => [20;24]
function draw2024S1Q1(ann) {
  const x0 = 52, y0 = 204, gw = 360, gh = 140;
  const px = (t) => x0 + (t / 24) * gw;
  const py = (v) => y0 - (v / 60) * gh;
  const pts = [
    [0, 38], [2, 26], [4, 18], [6, 22], [8, 32], [10, 42],
    [12, 48], [14, 54], [15, 55], [16, 50], [18, 40], [20, 30], [22, 20], [24, 14],
  ];
  const d = pts.map(([t, v], i) => `${i === 0 ? 'M' : 'L'} ${px(t).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Густина дрібнодисперсного пилу (мкг/м³)</text>
    <text x="22" y="40" font-size="11" fill="#64748B">Динаміка протягом доби (год)</text>
    ${ann ? `<rect x="${px(20)}" y="${y0 - gh}" width="${px(24) - px(20)}" height="${gh}" fill="#DCFCE7" opacity="0.72"/>` : ''}
  `;
  for (let v = 10; v <= 60; v += 10) {
    s += `<line x1="${x0}" y1="${py(v)}" x2="${x0 + gw}" y2="${py(v)}" stroke="#E2E8F0" stroke-dasharray="3,3" stroke-width="1"/>`;
    s += `<text x="${x0 - 8}" y="${py(v) + 4}" font-size="9.5" text-anchor="end" fill="#64748B">${v}</text>`;
  }
  for (let t = 0; t <= 24; t += 2) {
    s += `<line x1="${px(t)}" y1="${y0 - gh}" x2="${px(t)}" y2="${y0}" stroke="#F1F5F9" stroke-width="1"/>`;
    s += `<text x="${px(t)}" y="${y0 + 15}" font-size="9.5" text-anchor="middle" fill="#475569">${t}</text>`;
  }
  s += `
    <line x1="${x0}" y1="${y0 - gh}" x2="${x0}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + gw}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <path d="${d}" fill="none" stroke="#1D4ED8" stroke-width="2.5" stroke-linejoin="round"/>
  `;
  if (ann) {
    s += `<text x="${px(22)}" y="${y0 - gh + 16}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#166534">спадає</text>`;
    s += bottomBadge('Лише зменшувалась на [15; 24] ⊃ [20; 24] (варіант Д)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Графік густини пилу');
}
save('2024_s1_q1_clean.svg', draw2024S1Q1(false));
save('2024_s1_q1_ann.svg', draw2024S1Q1(true));

// 2) Triangle ABC, exterior angle at A = 100°, ∠C = 20°
function draw2024S1Q2(ann) {
  const A = [160, 185], C = [355, 185], B = [125, 76], D = [68, 185];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Трикутник ABC і зовнішній кут при вершині A</text>
    <line x1="${D[0]}" y1="${D[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#0F172A" stroke-width="2"/>
    <polygon points="${A} ${B} ${C}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
    <path d="M ${A[0] - 28},${A[1]} A 28,28 0 0 1 ${A[0] - 9},${A[1] - 26}" fill="none" stroke="#B45309" stroke-width="2"/>
    <text x="${A[0] - 58}" y="${A[1] - 20}" font-size="12" font-weight="700" fill="#B45309">100°</text>
    <text x="${C[0] - 56}" y="${C[1] - 6}" font-size="12" font-weight="700" fill="#0F172A">20°</text>
    ${ann ? `<text x="${A[0] + 10}" y="${A[1] - 10}" font-size="11.5" font-weight="700" fill="#1D4ED8">80°</text>
      <text x="${B[0] + 12}" y="${B[1] + 28}" font-size="12" font-weight="700" fill="#DC2626">∠B = 80°</text>` : ''}
    <text x="${A[0] - 4}" y="${A[1] + 18}" font-size="13" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 6}" font-size="13" font-weight="700">C</text>
  `;
  if (ann) {
    s += bottomBadge('Зовнішній кут = ∠B + ∠C ⇒ ∠B = 100° − 20° = 80° (Г)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Зовнішній кут трикутника ABC');
}
save('2024_s1_q2_clean.svg', draw2024S1Q2(false));
save('2024_s1_q2_ann.svg', draw2024S1Q2(true));

// 4) Cylinder with axial section ABCD (AB & CD are generatrices)
function draw2024S1Q4(ann) {
  const cx = 220, rx = 68, ry = 19, yTop = 76, yBot = 192;
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Циліндр і осьовий переріз ABCD</text>
    <ellipse cx="${cx}" cy="${yTop}" rx="${rx}" ry="${ry}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
    <path d="M ${cx - rx},${yBot} A ${rx},${ry} 0 0 0 ${cx + rx},${yBot}" fill="none" stroke="#0F172A" stroke-width="2"/>
    <path d="M ${cx - rx},${yBot} A ${rx},${ry} 0 0 1 ${cx + rx},${yBot}" fill="none" stroke="#64748B" stroke-width="1.5" stroke-dasharray="5,4"/>
    <rect x="${cx - rx}" y="${yTop}" width="${rx * 2}" height="${yBot - yTop}" fill="#EFF6FF" fill-opacity="0.45" stroke="none"/>
    <line x1="${cx - rx}" y1="${yTop}" x2="${cx - rx}" y2="${yBot}" stroke="${ann ? '#DC2626' : '#0F172A'}" stroke-width="${ann ? 3.2 : 2.2}"/>
    <line x1="${cx + rx}" y1="${yTop}" x2="${cx + rx}" y2="${yBot}" stroke="${ann ? '#DC2626' : '#0F172A'}" stroke-width="${ann ? 3.2 : 2.2}"/>
    <line x1="${cx - rx}" y1="${yTop}" x2="${cx + rx}" y2="${yTop}" stroke="#64748B" stroke-width="1.4" stroke-dasharray="4,3"/>
    <line x1="${cx - rx}" y1="${yBot}" x2="${cx + rx}" y2="${yBot}" stroke="#64748B" stroke-width="1.4" stroke-dasharray="4,3"/>
    <text x="${cx - rx - 16}" y="${yTop + 4}" font-size="13" font-weight="700">A</text>
    <text x="${cx - rx - 16}" y="${yBot + 4}" font-size="13" font-weight="700">B</text>
    <text x="${cx + rx + 8}" y="${yBot + 4}" font-size="13" font-weight="700">C</text>
    <text x="${cx + rx + 8}" y="${yTop + 4}" font-size="13" font-weight="700">D</text>
  `;
  if (ann) {
    s += bottomBadge('Твірною циліндра є відрізок AB (або CD) (варіант Д)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Циліндр і осьовий переріз ABCD');
}
save('2024_s1_q4_clean.svg', draw2024S1Q4(false));
save('2024_s1_q4_ann.svg', draw2024S1Q4(true));

// 7) Curve y = f(x) defined on [-3; 3], shifted right by 4 => [1; 7] in I and IV quadrants
function draw2024S1Q7(ann) {
  const x0 = 40, y0 = 54, gw = 360, gh = 160;
  const cx = 148, cy = 136, unit = 32;
  const px = (x) => cx + x * unit;
  const py = (y) => cy - y * unit;
  const curve = (shift) => [
    [-3, 1.4], [-2, 1.8], [-1, 1.2], [0, 0.5], [1.2, -0.4], [2.2, -1.3], [3, -1.7],
  ].map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${px(x + shift).toFixed(1)},${py(y).toFixed(1)}`).join(' ');
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Графік y = f(x) на [−3; 3] → зсув y = f(x − 4)</text>
    ${gridBg(x0, y0, gw, gh, 32)}
    <line x1="${x0}" y1="${cy}" x2="${x0 + gw}" y2="${cy}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y0 + gh}" stroke="#334155" stroke-width="1.5"/>
    <text x="${x0 + gw - 10}" y="${cy - 6}" font-size="11" fill="#334155">x</text>
    <text x="${cx + 6}" y="${y0 + 12}" font-size="11" fill="#334155">y</text>
    <path d="${curve(0)}" fill="none" stroke="${ann ? '#94A3B8' : '#0F172A'}" stroke-width="2.4" stroke-dasharray="${ann ? '4,3' : 'none'}"/>
    <circle cx="${px(-3)}" cy="${py(1.4)}" r="3.5" fill="${ann ? '#94A3B8' : '#0F172A'}"/>
    <circle cx="${px(3)}" cy="${py(-1.7)}" r="3.5" fill="${ann ? '#94A3B8' : '#0F172A'}"/>
    ${ann ? `
      <path d="${curve(4)}" fill="none" stroke="#1D4ED8" stroke-width="2.8"/>
      <circle cx="${px(1)}" cy="${py(1.4)}" r="4" fill="#1D4ED8"/>
      <circle cx="${px(7)}" cy="${py(-1.7)}" r="4" fill="#1D4ED8"/>
      <text x="${px(2)}" y="${py(1.8)}" font-size="11" font-weight="700" fill="#1D4ED8">I чв.</text>
      <text x="${px(6.2)}" y="${py(-0.5)}" font-size="11" font-weight="700" fill="#1D4ED8">IV чв.</text>
    ` : ''}
    <text x="${px(-3)}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="#475569">−3</text>
    <text x="${px(1)}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="#475569">1</text>
    <text x="${px(3)}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="#475569">3</text>
    <text x="${px(7)}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="#475569">7</text>
  `;
  if (ann) {
    s += bottomBadge('Зсув на 4 праворуч: [1; 7], y ∈ [−1,7; 1,8] → I та IV чверті (Г)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Зсув графіка y = f(x - 4)');
}
save('2024_s1_q7_clean.svg', draw2024S1Q7(false));
save('2024_s1_q7_ann.svg', draw2024S1Q7(true));

// 15) Rectangle ABCD, K on AD, BK=d, ∠AKB=α, ∠KCD=β
function draw2024S1Q15(ann) {
  const B = [72, 92], C = [364, 92], A = [72, 198], D = [364, 198];
  const K = [212, 198];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Прямокутник ABCD (BK = d, ∠AKB = α, ∠KCD = β)</text>
    <rect x="${B[0]}" y="${B[1]}" width="292" height="106" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${B[0]}" y1="${B[1]}" x2="${K[0]}" y2="${K[1]}" stroke="${ann ? '#1D4ED8' : '#0F172A'}" stroke-width="2.2"/>
    <line x1="${C[0]}" y1="${C[1]}" x2="${K[0]}" y2="${K[1]}" stroke="${ann ? '#15803D' : '#0F172A'}" stroke-width="2.2"/>
    <text x="128" y="140" font-size="12" font-weight="700" fill="#1D4ED8">d</text>
    <text x="${K[0] - 32}" y="${K[1] - 8}" font-size="12" font-weight="700" fill="#B45309">α</text>
    <text x="${C[0] - 32}" y="${C[1] + 40}" font-size="12" font-weight="700" fill="#15803D">β</text>
    ${ann ? `
      <text x="${(A[0] + K[0]) / 2}" y="${A[1] + 16}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">d·cos α</text>
      <text x="${(K[0] + D[0]) / 2}" y="${D[1] + 16}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#15803D">d·sin α·tg β</text>
    ` : ''}
    <text x="${A[0] - 14}" y="${A[1] + 6}" font-size="13" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="13" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="13" font-weight="700">D</text>
    <text x="${K[0] - 4}" y="${K[1] + 16}" font-size="13" font-weight="700">K</text>
  `;
  if (ann) {
    s += bottomBadge('AD = AK + KD = d(cos α + sin α·tg β) (варіант Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Прямокутник ABCD з кутами α та β');
}
save('2024_s1_q15_clean.svg', draw2024S1Q15(false));
save('2024_s1_q15_ann.svg', draw2024S1Q15(true));

// 16) Closed polyline ABCA: A(-1;0), B(0;1), C(1;0)
function draw2024S1Q16(ann) {
  const cx = 220, cy = 178, u = 74;
  const px = (x) => cx + x * u;
  const py = (y) => cy - y * u;
  let parabola = '';
  for (let x = -1.35; x <= 1.35; x += 0.08) {
    parabola += `${parabola ? 'L' : 'M'} ${px(x).toFixed(1)},${py(1 - x * x).toFixed(1)} `;
  }
  let cosCurve = '';
  for (let x = -1.6; x <= 1.6; x += 0.1) {
    cosCurve += `${cosCurve ? 'L' : 'M'} ${px(x).toFixed(1)},${py(Math.cos(x)).toFixed(1)} `;
  }
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Замкнена ламана ABCA на координатній площині</text>
    ${gridBg(72, 56, 296, 152, 37)}
    <line x1="72" y1="${cy}" x2="368" y2="${cy}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${cx}" y1="56" x2="${cx}" y2="208" stroke="#334155" stroke-width="1.5"/>
    <polygon points="${px(-1)},${py(0)} ${px(0)},${py(1)} ${px(1)},${py(0)}" fill="#EFF6FF" fill-opacity="0.7" stroke="#0F172A" stroke-width="2.5"/>
    ${ann ? `
      <path d="${parabola}" fill="none" stroke="#1D4ED8" stroke-width="2"/>
      <path d="${cosCurve}" fill="none" stroke="#DC2626" stroke-width="1.8" stroke-dasharray="5,3"/>
      <circle cx="${px(-1)}" cy="${py(0)}" r="4" fill="#1D4ED8"/>
      <circle cx="${px(0)}" cy="${py(1)}" r="4.5" fill="#15803D"/>
      <circle cx="${px(1)}" cy="${py(0)}" r="4" fill="#1D4ED8"/>
    ` : ''}
    <text x="${px(-1) - 18}" y="${py(0) + 16}" font-size="12" font-weight="700">A(−1;0)</text>
    <text x="${px(0) + 8}" y="${py(1) - 6}" font-size="12" font-weight="700">B(0;1)</text>
    <text x="${px(1) - 10}" y="${py(0) + 16}" font-size="12" font-weight="700">C(1;0)</text>
  `;
  if (ann) {
    s += bottomBadge('y = 0 → безліч (Д) · y = 1−x² → 3 (Г) · y = cos x → 1 (Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Трикутник ABCA на координатній площині');
}
save('2024_s1_q16_clean.svg', draw2024S1Q16(false));
save('2024_s1_q16_ann.svg', draw2024S1Q16(true));

// 18) Circumscribed isosceles trapezoid (P=100, AD-BC=14 => AB=25, BC=18, AD=32, h=24)
function draw2024S1Q18(ann) {
  // scale: 1 cm = 5 px => AD=160, BC=90, h=120
  const cx = 220, yTop = 82, yBot = 202, r = 60;
  const A = [cx - 80, yBot], D = [cx + 80, yBot], B = [cx - 45, yTop], C = [cx + 45, yTop];
  let s = `
    <text x="22" y="24" font-size="13" font-weight="700" fill="#0F172A">Описана рівнобічна трапеція (P = 100 см)</text>
    <text x="22" y="40" font-size="11" fill="#64748B">BC ∥ AD, AD − BC = 14 см</text>
    <polygon points="${A} ${B} ${C} ${D}" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.3"/>
    <circle cx="${cx}" cy="${yTop + r}" r="${r}" fill="#EFF6FF" fill-opacity="0.65" stroke="#1D4ED8" stroke-width="2"/>
    <circle cx="${cx}" cy="${yTop + r}" r="3" fill="#1D4ED8"/>
    ${ann ? `
      <line x1="${B[0]}" y1="${B[1]}" x2="${B[0]}" y2="${yBot}" stroke="#DC2626" stroke-width="2" stroke-dasharray="5,3"/>
      <rect x="${B[0] + 4}" y="${yTop + r - 30}" width="40" height="16" rx="3" fill="#FFFFFF" fill-opacity="0.92"/>
      <text x="${B[0] + 6}" y="${yTop + r - 18}" font-size="11.5" font-weight="700" fill="#DC2626">h = 24</text>
      <text x="${cx}" y="${yTop - 8}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">BC = 18 см</text>
      <text x="${cx}" y="${yBot + 16}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">AD = 32 см</text>
      <text x="${(A[0] + B[0]) / 2 - 8}" y="${yTop + r + 3}" font-size="11.5" font-weight="700" text-anchor="end" fill="#0F172A">25 см</text>
    ` : ''}
    <text x="${A[0] - 14}" y="${A[1] + 6}" font-size="12.5" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="12.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="12.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="12.5" font-weight="700">D</text>
  `;
  if (ann) {
    s += bottomBadge('m = 25 см (В) · AD = 32 см (Г) · h = √(25²−7²) = 24 см (Б)', 240);
  }
  return wrap(s, W, ann ? 274 : H, 'Рівнобічна трапеція описана навколо кола');
}
save('2024_s1_q18_clean.svg', draw2024S1Q18(false));
save('2024_s1_q18_ann.svg', draw2024S1Q18(true));

console.log('Generated 38 dual SVG diagrams (19 tasks) for 2025_s1, 2025_s2, and 2024_s1.');
