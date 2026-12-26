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

const save = (name, svg) => {
  fs.writeFileSync(path.join(OUT, name), svg, 'utf8');
};

const gridBg = (x0, y0, gw, gh, step = 28) => {
  let lines = '';
  for (let x = x0; x <= x0 + gw; x += step) {
    lines += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + gh}" stroke="#E2E8F0" stroke-width="1"/>`;
  }
  for (let y = y0; y <= y0 + gh; y += step) {
    lines += `<line x1="${x0}" y1="${y}" x2="${x0 + gw}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
  }
  return lines;
};

// ---------------------------------------------------------------------------
// 1) 2026_session1 Q1: Speed camera bar chart (40-60:8, 61-80:12, 81-100:15, 101-120:10, >120:4)
// ---------------------------------------------------------------------------
function makeBarChart(title, subtitle, bars, annTotalText, annNotes = []) {
  const x0 = 56, y0 = 210, gw = 352, gh = 148;
  const maxV = Math.max(...bars.map((b) => Math.abs(b.v))) * 1.2;
  let s = `
    <text x="22" y="26" font-size="13" font-weight="700" fill="#0F172A">${title}</text>
    <text x="22" y="42" font-size="11" fill="#64748B">${subtitle}</text>
    <line x1="${x0}" y1="${y0 - gh}" x2="${x0}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${x0}" y1="${y0}" x2="${x0 + gw}" y2="${y0}" stroke="#334155" stroke-width="1.5"/>
  `;
  const stepCount = 4;
  for (let i = 1; i <= stepCount; i++) {
    const val = Math.round((maxV / stepCount) * i);
    const y = y0 - (val / maxV) * gh;
    s += `<line x1="${x0}" y1="${y}" x2="${x0 + gw}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3,3" stroke-width="1"/>`;
    s += `<text x="${x0 - 8}" y="${y + 4}" font-size="10" text-anchor="end" fill="#64748B">${val}</text>`;
  }
  const slot = gw / bars.length;
  const bw = Math.min(44, slot * 0.62);
  bars.forEach((b, idx) => {
    const cx = x0 + slot * idx + slot / 2;
    const bh = (b.v / maxV) * gh;
    const fill = b.hi ? '#1D4ED8' : '#93C5FD';
    const stroke = b.hi ? '#1E3A8A' : '#3B82F6';
    s += `<rect x="${cx - bw / 2}" y="${y0 - bh}" width="${bw}" height="${bh}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    if (b.showVal) {
      s += `<text x="${cx}" y="${y0 - bh - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="${b.hi ? '#1D4ED8' : '#0F172A'}">${b.v}</text>`;
    }
    s += `<text x="${cx}" y="${y0 + 16}" font-size="10" text-anchor="middle" fill="#334155">${b.label}</text>`;
  });
  if (annTotalText) {
    s += `<rect x="200" y="14" width="220" height="28" rx="6" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.2"/>`;
    s += `<text x="310" y="32" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">${annTotalText}</text>`;
  }
  annNotes.forEach((n) => { s += n; });
  return wrap(s, W, H, title);
}

const s1q1Bars = [
  { label: '40–60', v: 8 },
  { label: '61–80', v: 12 },
  { label: '81–100', v: 15 },
  { label: '101–120', v: 10 },
  { label: '>120', v: 4 },
];
save('2026_s1_q1_clean.svg', makeBarChart('Фіксація швидкості (км/год)', 'Кількість автомобілів за інтервалами', s1q1Bars, null));
save('2026_s1_q1_ann.svg', makeBarChart(
  'Фіксація швидкості (км/год)',
  'Сума висот усіх стовпців',
  s1q1Bars.map((b) => ({ ...b, hi: true, showVal: true })),
  '8 + 12 + 15 + 10 + 4 = 49'
));

// ---------------------------------------------------------------------------
// 2) 2026_session1 Q3: Trapezoid ladder ABCD (without base AD), ∠BCD=110°, find ∠BAD
// ---------------------------------------------------------------------------
function drawS1Q3(ann) {
  let s = `
    <polygon points="145,70 295,70 355,205 85,205" fill="${ann ? '#F8FAFC' : 'none'}" stroke="none"/>
    <polyline points="85,205 145,70 295,70 355,205" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linejoin="round"/>
    <line x1="85" y1="205" x2="355" y2="205" stroke="${ann ? '#1D4ED8' : '#CBD5E1'}" stroke-width="${ann ? 2 : 1.5}" stroke-dasharray="6,5"/>
    <circle cx="85" cy="205" r="3.5" fill="#0F172A"/><text x="66" y="212" font-size="14" font-weight="700" fill="#0F172A">A</text>
    <circle cx="145" cy="70" r="3.5" fill="#0F172A"/><text x="130" y="60" font-size="14" font-weight="700" fill="#0F172A">B</text>
    <circle cx="295" cy="70" r="3.5" fill="#0F172A"/><text x="303" y="60" font-size="14" font-weight="700" fill="#0F172A">C</text>
    <circle cx="355" cy="205" r="3.5" fill="#0F172A"/><text x="364" y="212" font-size="14" font-weight="700" fill="#0F172A">D</text>
    <!-- Angle BCD = 110° -->
    <path d="M 271,70 A 24,24 0 0 0 305,92" fill="${ann ? '#FEF3C7' : 'none'}" stroke="#B45309" stroke-width="2"/>
    <text x="255" y="102" font-size="13" font-weight="700" fill="#B45309">110°</text>
    <!-- Equal side ticks AB = CD -->
    <line x1="109" y1="136" x2="122" y2="142" stroke="#0F172A" stroke-width="2"/>
    <line x1="318" y1="142" x2="331" y2="136" stroke="#0F172A" stroke-width="2"/>
    <!-- Horizontal rungs (ladder motif) -->
    <line x1="128" y1="108" x2="312" y2="108" stroke="#94A3B8" stroke-width="1.2"/>
    <line x1="111" y1="148" x2="329" y2="148" stroke="#94A3B8" stroke-width="1.2"/>
  `;
  if (ann) {
    s += `
      <path d="M 111,205 A 26,26 0 0 0 96,181" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2"/>
      <text x="116" y="196" font-size="13" font-weight="700" fill="#1D4ED8">70°</text>
      <path d="M 329,205 A 26,26 0 0 1 344,181" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2"/>
      <text x="299" y="196" font-size="13" font-weight="700" fill="#1D4ED8">70°</text>
      <text x="220" y="34" font-size="12.5" font-weight="700" text-anchor="middle" fill="#1E40AF">BC ∥ AD ⇒ ∠A = ∠D = 180° − 110° = 70°</text>
      <text x="220" y="232" font-size="11.5" text-anchor="middle" fill="#64748B">Допоміжна лінія: основа AD рівнобічної трапеції ABCD</text>
    `;
  } else {
    s += `<text x="220" y="232" font-size="11.5" text-anchor="middle" fill="#64748B">Рівнобічна трапеція ABCD (BC ∥ AD)</text>`;
  }
  return wrap(s, W, H, 'Трапеція-драбина ABCD');
}
save('2026_s1_q3_clean.svg', drawS1Q3(false));
save('2026_s1_q3_ann.svg', drawS1Q3(true));

// ---------------------------------------------------------------------------
// 3) 2026_session1 Q6: Graph y=f(x) on [-4;4], negative on (1;3)
// ---------------------------------------------------------------------------
function drawS1Q6(ann) {
  const ox = 220, oy = 132, u = 38;
  const pt = (x, y) => `${ox + x * u},${oy - y * u}`;
  let s = gridBg(ox - 4 * u, oy - 2 * u, 8 * u, 4 * u, u);
  s += `
    <line x1="${ox - 4.7 * u}" y1="${oy}" x2="${ox + 4.7 * u}" y2="${oy}" stroke="#334155" stroke-width="1.6"/>
    <line x1="${ox}" y1="${oy + 2.6 * u}" x2="${ox}" y2="${oy - 2.6 * u}" stroke="#334155" stroke-width="1.6"/>
    <polygon points="${ox + 4.7 * u},${oy} ${ox + 4.5 * u},${oy - 4} ${ox + 4.5 * u},${oy + 4}" fill="#334155"/>
    <polygon points="${ox},${oy - 2.6 * u} ${ox - 4},${oy - 2.4 * u} ${ox + 4},${oy - 2.4 * u}" fill="#334155"/>
    <text x="${ox + 4.55 * u}" y="${oy - 8}" font-size="12" font-style="italic" font-weight="700" fill="#0F172A">x</text>
    <text x="${ox + 9}" y="${oy - 2.4 * u}" font-size="12" font-style="italic" font-weight="700" fill="#0F172A">y</text>
    <text x="${ox - 12}" y="${oy + 15}" font-size="11" fill="#475569">0</text>
    <text x="${ox + u - 3}" y="${oy + 15}" font-size="11" fill="#475569">1</text>
    <text x="${ox + 2 * u - 3}" y="${oy + 15}" font-size="11" fill="#475569">2</text>
    <text x="${ox + 3 * u - 3}" y="${oy + 15}" font-size="11" fill="#475569">3</text>
    <text x="${ox + 4 * u - 3}" y="${oy + 15}" font-size="11" fill="#475569">4</text>
    <text x="${ox - 4 * u - 8}" y="${oy + 15}" font-size="11" fill="#475569">−4</text>
    <text x="${ox - 16}" y="${oy - u + 4}" font-size="11" fill="#475569">1</text>
  `;
  if (ann) {
    s += `<rect x="${ox + u}" y="${oy}" width="${u}" height="${2.2 * u}" fill="#DBEAFE" opacity="0.7"/>`;
    s += `<line x1="${ox + u}" y1="${oy}" x2="${ox + 3 * u}" y2="${oy}" stroke="#DC2626" stroke-width="4" opacity="0.55"/>`;
    s += `<line x1="${ox + u}" y1="${oy}" x2="${ox + 2 * u}" y2="${oy}" stroke="#1D4ED8" stroke-width="4"/>`;
    s += `<text x="${ox + 1.5 * u}" y="${oy - 10}" font-size="11" font-weight="700" text-anchor="middle" fill="#1E40AF">(1; 2]</text>`;
    s += `<text x="220" y="22" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">f(x) &lt; 0 на (1; 3) ⇒ (1; 2] ⊂ (1; 3)</text>`;
  }
  const pathD = `M ${pt(-4, 0)} C ${pt(-3.3, 1.5)} ${pt(-2.5, 2.0)} ${pt(-1.8, 1.6)} S ${pt(0.2, 0.9)} ${pt(1, 0)} C ${pt(1.5, -1.1)} ${pt(2.3, -1.5)} ${pt(3, 0)} C ${pt(3.4, 0.8)} ${pt(3.7, 1.2)} ${pt(4, 1.4)}`;
  s += `<path d="${pathD}" fill="none" stroke="#0F172A" stroke-width="2.6"/>`;
  s += `<circle cx="${ox - 4 * u}" cy="${oy}" r="4" fill="#0F172A"/>`;
  s += `<circle cx="${ox + 4 * u}" cy="${oy - 1.4 * u}" r="4" fill="#0F172A"/>`;
  s += `<circle cx="${ox + u}" cy="${oy}" r="3.5" fill="${ann ? '#DC2626' : '#0F172A'}"/>`;
  s += `<circle cx="${ox + 3 * u}" cy="${oy}" r="3.5" fill="${ann ? '#DC2626' : '#0F172A'}"/>`;
  return wrap(s, W, H, 'Графік y=f(x) на [-4;4]');
}
save('2026_s1_q6_clean.svg', drawS1Q6(false));
save('2026_s1_q6_ann.svg', drawS1Q6(true));

// ---------------------------------------------------------------------------
// 4) 2026_session1 Q8: 3D Parallelepiped with A(0;0;0), D(0;3;0), B1(2;0;4), vector DB1
// ---------------------------------------------------------------------------
function drawS1Q8(ann) {
  const proj = (x, y, z) => [175 + y * 36 - x * 28, 200 - z * 28 + x * 14];
  const P = {
    A: proj(0, 0, 0), B: proj(2, 0, 0), C: proj(2, 3, 0), D: proj(0, 3, 0),
    A1: proj(0, 0, 4), B1: proj(2, 0, 4), C1: proj(2, 3, 4), D1: proj(0, 3, 4),
  };
  const seg = (p, q, st = '#0F172A', sw = 1.8, dash = '') =>
    `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${st}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
  let s = `
    <!-- Axes -->
    ${seg(P.A, proj(3.6, 0, 0), '#64748B', 1.2)}
    ${seg(P.A, proj(0, 4.7, 0), '#64748B', 1.2)}
    ${seg(P.A, proj(0, 0, 5.1), '#64748B', 1.2)}
    <text x="${proj(3.75, 0, 0)[0] - 8}" y="${proj(3.75, 0, 0)[1] + 4}" font-size="12" font-style="italic" font-weight="700" fill="#475569">x</text>
    <text x="${proj(0, 4.85, 0)[0]}" y="${proj(0, 4.85, 0)[1] + 4}" font-size="12" font-style="italic" font-weight="700" fill="#475569">y</text>
    <text x="${proj(0, 0, 5.25)[0] + 6}" y="${proj(0, 0, 5.25)[1] + 4}" font-size="12" font-style="italic" font-weight="700" fill="#475569">z</text>
    <!-- Hidden edges -->
    ${seg(P.A, P.B, '#475569', 1.5, '5,4')}
    ${seg(P.A, P.D, '#475569', 1.5, '5,4')}
    ${seg(P.A, P.A1, '#475569', 1.5, '5,4')}
    <!-- Visible edges -->
    ${seg(P.B, P.C)}${seg(P.C, P.D)}
    ${seg(P.A1, P.B1)}${seg(P.B1, P.C1)}${seg(P.C1, P.D1)}${seg(P.D1, P.A1)}
    ${seg(P.B, P.B1)}${seg(P.C, P.C1)}${seg(P.D, P.D1)}
  `;
  if (ann) {
    s += `
      <defs><marker id="arrDB" markerWidth="9" markerHeight="9" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#1D4ED8"/></marker></defs>
      <line x1="${P.D[0]}" y1="${P.D[1]}" x2="${P.B1[0]}" y2="${P.B1[1]}" stroke="#1D4ED8" stroke-width="2.8" marker-end="url(#arrDB)"/>
      <text x="330" y="34" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">DB₁ = B₁ − D = (2−0; 0−3; 4−0)</text>
      <text x="330" y="52" font-size="12.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">= (2; −3; 4)</text>
    `;
  }
  const lbl = (k, dx, dy, txt = k, col = '#0F172A') =>
    `<circle cx="${P[k][0]}" cy="${P[k][1]}" r="3" fill="${col}"/><text x="${P[k][0] + dx}" y="${P[k][1] + dy}" font-size="12" font-weight="700" fill="${col}">${txt}</text>`;
  s += lbl('A', -54, -4, 'A(0;0;0)');
  s += lbl('B', -18, 16, 'B');
  s += lbl('C', 6, 15, 'C');
  s += lbl('D', 8, -5, 'D(0;3;0)', ann ? '#1D4ED8' : '#0F172A');
  s += lbl('A1', -18, -6, 'A₁');
  s += lbl('B1', -66, -4, 'B₁(2;0;4)', ann ? '#1D4ED8' : '#0F172A');
  s += lbl('C1', 8, 4, 'C₁');
  s += lbl('D1', 8, -4, 'D₁');
  return wrap(s, W, H, 'Прямокутний паралелепіпед ABCDA1B1C1D1');
}
save('2026_s1_q8_clean.svg', drawS1Q8(false));
save('2026_s1_q8_ann.svg', drawS1Q8(true));

// ---------------------------------------------------------------------------
// 5) 2026_session1 Q10: Triangle ABC inscribed in circle O, AC diameter
// ---------------------------------------------------------------------------
function drawS1Q10(ann) {
  const cx = 220, cy = 140, r = 84;
  const A = [cx - r, cy], C = [cx + r, cy];
  const B = [cx + r * Math.cos((-125 * Math.PI) / 180), cy + r * Math.sin((-125 * Math.PI) / 180)];
  let s = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0F172A" stroke-width="2"/>
    <polygon points="${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}" fill="${ann ? '#F8FAFC' : 'none'}" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="3.5" fill="#0F172A"/>
    <text x="${A[0] - 18}" y="${A[1] + 5}" font-size="14" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] - 6}" y="${B[1] - 10}" font-size="14" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] + 8}" y="${C[1] + 5}" font-size="14" font-weight="700" fill="#0F172A">C</text>
    <text x="${cx - 4}" y="${cy + 18}" font-size="13" font-weight="700" fill="#0F172A">O</text>
  `;
  if (ann) {
    s += `
      <line x1="${cx}" y1="${cy}" x2="${B[0]}" y2="${B[1]}" stroke="#1D4ED8" stroke-width="2" stroke-dasharray="5,4"/>
      <text x="${(cx + B[0]) / 2 - 14}" y="${(cy + B[1]) / 2}" font-size="11.5" font-weight="700" fill="#1D4ED8">R</text>
      <text x="${(cx + A[0]) / 2}" y="${cy + 16}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">R</text>
      <text x="${(cx + C[0]) / 2}" y="${cy + 16}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">R</text>
      <rect x="${B[0] - 7}" y="${B[1] + 7}" width="11" height="11" transform="rotate(55 ${B[0]} ${B[1]})" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.5"/>
      <text x="220" y="28" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">I: ∠ABC = 90° · II: ∠BOC = 2∠BAC · III: AC = 2·OB</text>
      <text x="220" y="246" font-size="11.5" text-anchor="middle" fill="#047857" font-weight="700">OA = OB = OC = R (радіус описаного кола)</text>
    `;
  }
  return wrap(s, W, H, 'Трикутник ABC вписаний у коло на діаметрі AC');
}
save('2026_s1_q10_clean.svg', drawS1Q10(false));
save('2026_s1_q10_ann.svg', drawS1Q10(true));

// ---------------------------------------------------------------------------
// 6) 2026_session1 Q12: Area bounded by y=e^x, axes, x=1
// ---------------------------------------------------------------------------
function drawIntegralExp(ann, fnLabel, expr, base, yMax, shadeBetween) {
  const ox = 135, oy = 212, ux = 145, uy = 52;
  const pts = [];
  for (let x = -0.35; x <= 1.25; x += 0.05) {
    pts.push(`${(ox + x * ux).toFixed(1)},${(oy - Math.pow(base, x) * uy).toFixed(1)}`);
  }
  const shadePts = [];
  if (shadeBetween) {
    shadePts.push(`${ox},${oy - 2 * uy}`);
    for (let x = 0; x <= 1.001; x += 0.05) {
      shadePts.push(`${(ox + x * ux).toFixed(1)},${(oy - Math.pow(base, x) * uy).toFixed(1)}`);
    }
  } else {
    shadePts.push(`${ox},${oy}`);
    for (let x = 0; x <= 1.001; x += 0.05) {
      shadePts.push(`${(ox + x * ux).toFixed(1)},${(oy - Math.pow(base, x) * uy).toFixed(1)}`);
    }
    shadePts.push(`${ox + ux},${oy}`);
  }
  let s = gridBg(60, 26, 330, 198, 28);
  s += `
    <polygon points="${shadePts.join(' ')}" fill="${ann ? '#BFDBFE' : '#CBD5E1'}" opacity="0.8"/>
    <line x1="60" y1="${oy}" x2="395" y2="${oy}" stroke="#334155" stroke-width="1.6"/>
    <line x1="${ox}" y1="230" x2="${ox}" y2="26" stroke="#334155" stroke-width="1.6"/>
    <text x="389" y="${oy + 16}" font-size="12" font-style="italic" font-weight="700" fill="#0F172A">x</text>
    <text x="${ox + 10}" y="38" font-size="12" font-style="italic" font-weight="700" fill="#0F172A">y</text>
    <text x="${ox - 12}" y="${oy + 15}" font-size="11" fill="#475569">0</text>
    <line x1="${ox + ux}" y1="${oy}" x2="${ox + ux}" y2="${oy - yMax * uy}" stroke="${ann ? '#1D4ED8' : '#475569'}" stroke-width="1.6" stroke-dasharray="5,4"/>
    <text x="${ox + ux - 3}" y="${oy + 16}" font-size="11.5" font-weight="700" fill="#0F172A">1</text>
    <text x="${ox - 14}" y="${oy - uy + 4}" font-size="11" fill="#475569">1</text>
    ${shadeBetween ? `<line x1="${ox - 12}" y1="${oy - 2 * uy}" x2="${ox + ux + 26}" y2="${oy - 2 * uy}" stroke="#B45309" stroke-width="1.8"/><text x="${ox - 18}" y="${oy - 2 * uy + 4}" font-size="11.5" font-weight="700" fill="#B45309">2</text>` : ''}
    <polyline points="${pts.join(' ')}" fill="none" stroke="#0F172A" stroke-width="2.6"/>
    <text x="${ox + ux + 10}" y="${oy - yMax * uy + 10}" font-size="12.5" font-weight="700" font-style="italic" fill="#0F172A">${fnLabel}</text>
  `;
  if (ann) {
    s += `
      <rect x="200" y="14" width="222" height="30" rx="6" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.2"/>
      <text x="311" y="33" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">${expr}</text>
    `;
  }
  return wrap(s, W, H, `Площа під графіком ${fnLabel}`);
}
save('2026_s1_q12_clean.svg', drawIntegralExp(false, 'y = eˣ', '', Math.E, Math.E, false));
save('2026_s1_q12_ann.svg', drawIntegralExp(true, 'y = eˣ', 'S = ∫₀¹ eˣ dx = e¹ − e⁰ = e − 1', Math.E, Math.E, false));

// ---------------------------------------------------------------------------
// 7) 2026_session1 Q13: Isosceles △ABC, ∠B=120°, AC=24, K,M midpoints AB,AC
// ---------------------------------------------------------------------------
function drawS1Q13(ann) {
  const A = [65, 196], C = [375, 196], B = [220, 106];
  const K = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const M = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
  let s = `
    <polygon points="${K[0]},${K[1]} ${B[0]},${B[1]} ${C[0]},${C[1]} ${M[0]},${M[1]}" fill="${ann ? '#DBEAFE' : '#E2E8F0'}" opacity="0.85"/>
    <polygon points="${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}" fill="none" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
    <line x1="${K[0]}" y1="${K[1]}" x2="${M[0]}" y2="${M[1]}" stroke="#0F172A" stroke-width="2"/>
    <text x="${A[0] - 18}" y="${A[1] + 5}" font-size="14" font-weight="700" fill="#0F172A">A</text>
    <text x="${B[0] - 5}" y="${B[1] - 12}" font-size="14" font-weight="700" fill="#0F172A">B</text>
    <text x="${C[0] + 8}" y="${C[1] + 5}" font-size="14" font-weight="700" fill="#0F172A">C</text>
    <text x="${K[0] - 18}" y="${K[1] - 4}" font-size="14" font-weight="700" fill="#1D4ED8">K</text>
    <text x="${M[0] - 5}" y="${M[1] + 20}" font-size="14" font-weight="700" fill="#1D4ED8">M</text>
    <text x="${B[0]}" y="${B[1] + 28}" font-size="12" font-weight="700" text-anchor="middle" fill="#B45309">120°</text>
    <text x="220" y="236" font-size="12" font-weight="700" text-anchor="middle" fill="#334155">AC = 24 (AM = MC = 12)</text>
  `;
  if (ann) {
    s += `
      <line x1="${B[0]}" y1="${B[1]}" x2="${M[0]}" y2="${M[1]}" stroke="#B45309" stroke-width="1.8" stroke-dasharray="5,4"/>
      <text x="${M[0] + 10}" y="${(B[1] + M[1]) / 2}" font-size="11.5" font-weight="700" fill="#B45309">h = 4√3</text>
      <text x="220" y="28" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">S(△AKM) = ¼·S(△ABC) ⇒ S(KBCM) = ¾·48√3 = 36√3</text>
      <text x="${K[0] + 28}" y="${K[1] + 32}" font-size="11.5" font-weight="700" fill="#1E40AF">¼ S</text>
      <text x="${M[0] + 58}" y="${K[1] + 32}" font-size="12" font-weight="700" fill="#1E40AF">¾ S</text>
    `;
  }
  return wrap(s, W, H, 'Рівнобедрений трикутник ABC із середньою лінією KM');
}
save('2026_s1_q13_clean.svg', drawS1Q13(false));
save('2026_s1_q13_ann.svg', drawS1Q13(true));

// ---------------------------------------------------------------------------
// 8) 2026_session1 Q18: Square ABCD (d=8√2), midpoints M,N, inscribed circle O, median AP
// ---------------------------------------------------------------------------
function drawS1Q18(ann) {
  const x = 135, y = 42, a = 170;
  const A = [x, y + a], B = [x, y], C = [x + a, y], D = [x + a, y + a];
  const M = [x, y + a / 2], N = [x + a / 2, y + a], P = [x + a / 2, y], O = [x + a / 2, y + a / 2];
  let s = `
    <rect x="${x}" y="${y}" width="${a}" height="${a}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <circle cx="${O[0]}" cy="${O[1]}" r="${a / 2}" fill="none" stroke="#64748B" stroke-width="1.5" stroke-dasharray="${ann ? 'none' : '4,4'}"/>
    <text x="${A[0] - 16}" y="${A[1] + 6}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 16}" y="${B[1] + 4}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 4}" font-size="13.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="13.5" font-weight="700">D</text>
    <text x="220" y="236" font-size="12" text-anchor="middle" fill="#475569">Квадрат ABCD · d = 8√2</text>
  `;
  if (ann) {
    s += `
      <line x1="${B[0]}" y1="${B[1]}" x2="${D[0]}" y2="${D[1]}" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="4,4"/>
      <line x1="${M[0]}" y1="${M[1]}" x2="${N[0]}" y2="${N[1]}" stroke="#1D4ED8" stroke-width="2.4"/>
      <line x1="${A[0]}" y1="${A[1]}" x2="${P[0]}" y2="${P[1]}" stroke="#047857" stroke-width="2.2"/>
      <line x1="${O[0]}" y1="${O[1]}" x2="${N[0]}" y2="${N[1]}" stroke="#B45309" stroke-width="2.2"/>
      <circle cx="${M[0]}" cy="${M[1]}" r="3.5" fill="#1D4ED8"/><text x="${M[0] - 18}" y="${M[1] + 4}" font-size="12" font-weight="700" fill="#1D4ED8">M</text>
      <circle cx="${N[0]}" cy="${N[1]}" r="3.5" fill="#1D4ED8"/><text x="${N[0] - 4}" y="${N[1] + 15}" font-size="12" font-weight="700" fill="#1D4ED8">N</text>
      <circle cx="${P[0]}" cy="${P[1]}" r="3.5" fill="#047857"/><text x="${P[0] - 4}" y="${P[1] - 8}" font-size="12" font-weight="700" fill="#047857">P</text>
      <circle cx="${O[0]}" cy="${O[1]}" r="3" fill="#B45309"/>
      <text x="220" y="24" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">a = 8 · MN = 4√2 · r = 4 · AP = √(8²+4²) = 4√5</text>
    `;
  }
  return wrap(s, W, H, 'Квадрат ABCD із діагоналлю 8√2');
}
save('2026_s1_q18_clean.svg', drawS1Q18(false));
save('2026_s1_q18_ann.svg', drawS1Q18(true));

// ---------------------------------------------------------------------------
// 9) 2026_session1 Q21: Pyramid SABCD on rhombus (BD=20, SA=SC=25, SB=SD=26) + prism
// ---------------------------------------------------------------------------
function drawS1Q21(ann) {
  const S = [220, 42], A = [110, 178], D = [220, 212], C = [330, 178], B = [220, 144], O = [220, 178];
  const seg = (p, q, st = '#0F172A', sw = 2, d = '') =>
    `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${st}" stroke-width="${sw}" ${d ? `stroke-dasharray="${d}"` : ''}/>`;
  let s = `
    ${seg(A, B, '#475569', 1.6, '5,4')}${seg(B, C, '#475569', 1.6, '5,4')}${seg(S, B, '#475569', 1.6, '5,4')}
    ${seg(A, D)}${seg(D, C)}${seg(S, A)}${seg(S, D)}${seg(S, C)}
    ${seg(A, C, ann ? '#1D4ED8' : '#94A3B8', 1.4, '4,4')}
    ${seg(B, D, ann ? '#047857' : '#94A3B8', 1.4, '4,4')}
    <text x="${S[0] - 4}" y="${S[1] - 10}" font-size="13.5" font-weight="700">S</text>
    <text x="${A[0] - 16}" y="${A[1] + 5}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] + 6}" y="${B[1] - 2}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] + 8}" y="${C[1] + 5}" font-size="13.5" font-weight="700">C</text>
    <text x="${D[0] - 5}" y="${D[1] + 18}" font-size="13.5" font-weight="700">D</text>
    <text x="${O[0] + 5}" y="${O[1] - 5}" font-size="12" fill="#475569">O</text>
  `;
  if (ann) {
    s += `
      ${seg(S, O, '#B45309', 2.4)}
      <text x="${O[0] + 6}" y="114" font-size="11.5" font-weight="700" fill="#B45309">SO = 24</text>
      <text x="150" y="102" font-size="11" font-weight="700" fill="#0F172A">SA=25</text>
      <text x="275" y="102" font-size="11" font-weight="700" fill="#0F172A">SC=25</text>
      <text x="165" y="172" font-size="11" font-weight="700" fill="#1D4ED8">AO=7</text>
      <text x="220" y="24" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">BO=10, SB=26 ⇒ H=24; AO=7 ⇒ AC=14, S=140, Hₚ=20 ⇒ V=2800</text>
    `;
  } else {
    s += `<text x="220" y="242" font-size="11.5" text-anchor="middle" fill="#64748B">Ромб ABCD: BD=20 · SA=SC=25, SB=SD=26</text>`;
  }
  return wrap(s, W, H, 'Піраміда SABCD з ромбом в основі');
}
save('2026_s1_q21_clean.svg', drawS1Q21(false));
save('2026_s1_q21_ann.svg', drawS1Q21(true));

// ---------------------------------------------------------------------------
// 10) 2026_session2 Q1: Elephant mass change chart (Dec base 4235 kg, June +60 kg)
// ---------------------------------------------------------------------------
const s2q1Bars = [
  { label: 'Січ', v: 15 },
  { label: 'Лют', v: 30 },
  { label: 'Бер', v: 25 },
  { label: 'Кві', v: 40 },
  { label: 'Тра', v: 45 },
  { label: 'Чер', v: 60, hi: true },
];
save('2026_s2_q1_clean.svg', makeBarChart('Зміна маси слоненяти (кг)', 'Порівняно з груднем (4,235 т = 4235 кг)', s2q1Bars.map((b) => ({ ...b, hi: false })), null));
save('2026_s2_q1_ann.svg', makeBarChart('Зміна маси слоненяти (кг)', 'Червень: +60 кг до грудня', s2q1Bars.map((b) => ({ ...b, showVal: b.hi })), '4235 + 60 = 4295 кг'));

// ---------------------------------------------------------------------------
// 11) 2026_session2 Q3: Tablet stand triangle, ext ∠BKD=128°, ∠ADK=68°, find ∠BAD
// ---------------------------------------------------------------------------
function drawS2Q3(ann) {
  const A = [90, 200], D = [300, 200], K = [225, 92], B = [168, 44];
  let s = `
    <line x1="60" y1="200" x2="365" y2="200" stroke="#94A3B8" stroke-width="2"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#0F172A" stroke-width="4" stroke-linecap="round"/>
    <line x1="${K[0]}" y1="${K[1]}" x2="${D[0]}" y2="${D[1]}" stroke="#0F172A" stroke-width="2.6"/>
    <text x="${A[0] - 18}" y="${A[1] - 6}" font-size="13.5" font-weight="700">A</text>
    <text x="${D[0] + 6}" y="${D[1] - 6}" font-size="13.5" font-weight="700">D</text>
    <text x="${K[0] + 8}" y="${K[1] - 4}" font-size="13.5" font-weight="700">K</text>
    <text x="${B[0] - 18}" y="${B[1] + 6}" font-size="13.5" font-weight="700">B</text>
    <text x="${K[0] - 34}" y="${K[1] - 2}" font-size="12" font-weight="700" fill="#B45309">128°</text>
    <text x="${D[0] - 40}" y="${D[1] - 10}" font-size="12" font-weight="700" fill="#047857">68°</text>
  `;
  if (ann) {
    s += `
      <text x="${A[0] + 28}" y="${A[1] - 10}" font-size="12.5" font-weight="700" fill="#1D4ED8">60°</text>
      <text x="220" y="25" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">Зовнішній кут: ∠BKD = ∠BAD + ∠ADK ⇒ ∠BAD = 128° − 68° = 60°</text>
    `;
  }
  return wrap(s, W, H, 'Підставка для планшета');
}
save('2026_s2_q3_clean.svg', drawS2Q3(false));
save('2026_s2_q3_ann.svg', drawS2Q3(true));

// ---------------------------------------------------------------------------
// 12) 2026_session2 Q6: Odd function fragment through (2;2), find symmetric M(-2;-2)
// ---------------------------------------------------------------------------
function drawS2Q6(ann) {
  const ox = 220, oy = 132, u = 34;
  const pt = (x, y) => [ox + x * u, oy - y * u];
  let s = gridBg(ox - 4 * u, oy - 3 * u, 8 * u, 6 * u, u);
  s += `
    <line x1="${ox - 4.5 * u}" y1="${oy}" x2="${ox + 4.5 * u}" y2="${oy}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${ox}" y1="${oy + 3.2 * u}" x2="${ox}" y2="${oy - 3.2 * u}" stroke="#334155" stroke-width="1.5"/>
    <text x="${ox + 4.3 * u}" y="${oy - 8}" font-size="12" font-style="italic" font-weight="700">x</text>
    <text x="${ox + 8}" y="${oy - 2.9 * u}" font-size="12" font-style="italic" font-weight="700">y</text>
    <path d="M ${pt(0, 0).join(',')} Q ${pt(1, 0.4).join(',')} ${pt(2, 2).join(',')} T ${pt(3.1, 2.7).join(',')}" fill="none" stroke="#0F172A" stroke-width="2.5"/>
  `;
  const pts = [
    ['K', -2, 2], ['L', -1, -2], ['M', -2, -2], ['N', -3, -1], ['P', 2, -2],
  ];
  pts.forEach(([lbl, x, y]) => {
    const [px, py] = pt(x, y);
    const hi = ann && lbl === 'M';
    s += `<circle cx="${px}" cy="${py}" r="${hi ? 5.5 : 4}" fill="${hi ? '#1D4ED8' : '#475569'}"/>`;
    s += `<text x="${px + 8}" y="${py + 4}" font-size="12" font-weight="700" fill="${hi ? '#1D4ED8' : '#0F172A'}">${lbl}</text>`;
  });
  const [p2x, p2y] = pt(2, 2);
  s += `<circle cx="${p2x}" cy="${p2y}" r="4.5" fill="#047857"/><text x="${p2x + 8}" y="${p2y - 4}" font-size="11.5" font-weight="700" fill="#047857">(2; 2)</text>`;
  if (ann) {
    const [mx, my] = pt(-2, -2);
    s += `<line x1="${mx}" y1="${my}" x2="${p2x}" y2="${p2y}" stroke="#1D4ED8" stroke-width="1.8" stroke-dasharray="5,4"/>`;
    s += `<text x="220" y="20" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">Непарна ⇒ симетрія відносно (0;0): (2;2) → M(−2;−2)</text>`;
  }
  return wrap(s, W, H, 'Непарна функція: симетрична точка M');
}
save('2026_s2_q6_clean.svg', drawS2Q6(false));
save('2026_s2_q6_ann.svg', drawS2Q6(true));

// ---------------------------------------------------------------------------
// 13) 2026_session2 Q13: Rectangle ABCD + circle O tangent to AB,AD,BC(K), OD=24, ∠ADO=30°
// ---------------------------------------------------------------------------
function drawS2Q13(ann) {
  const x = 92, y = 66, h = 132, w = 230, r = h / 2;
  const cx = x + r, cy = y + r;
  let s = `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0F172A" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="3" fill="#0F172A"/>
    <line x1="${cx}" y1="${cy}" x2="${x + w}" y2="${y + h}" stroke="${ann ? '#1D4ED8' : '#475569'}" stroke-width="2"/>
    <text x="${x - 16}" y="${y + 4}" font-size="13" font-weight="700">B</text>
    <text x="${x + w + 6}" y="${y + 4}" font-size="13" font-weight="700">C</text>
    <text x="${x + w + 6}" y="${y + h + 6}" font-size="13" font-weight="700">D</text>
    <text x="${x - 16}" y="${y + h + 6}" font-size="13" font-weight="700">A</text>
    <text x="${cx - 4}" y="${cy - 8}" font-size="12.5" font-weight="700">O</text>
    <text x="${cx - 4}" y="${y - 8}" font-size="12.5" font-weight="700">K</text>
    <text x="${(cx + x + w) / 2 + 6}" y="${(cy + y + h) / 2 - 6}" font-size="11.5" font-weight="700" fill="#B45309">24</text>
    <text x="${x + w - 48}" y="${y + h - 8}" font-size="11.5" font-weight="700" fill="#B45309">30°</text>
  `;
  if (ann) {
    s += `
      <polygon points="${cx},${cy} ${cx},${y} ${x + w},${y} ${x + w},${y + h}" fill="#DBEAFE" opacity="0.6"/>
      <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${y + h}" stroke="#047857" stroke-width="2" stroke-dasharray="4,4"/>
      <text x="${cx + 5}" y="${cy + 36}" font-size="11" font-weight="700" fill="#047857">r=12</text>
      <text x="220" y="26" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">OM=r=24·sin30°=12 · MD=12√3 ⇒ S(OKCD) = 216√3</text>
    `;
  }
  return wrap(s, W, H, 'Прямокутник ABCD і коло, дотичне до трьох сторін');
}
save('2026_s2_q13_clean.svg', drawS2Q13(false));
save('2026_s2_q13_ann.svg', drawS2Q13(true));

// ---------------------------------------------------------------------------
// 14) 2026_session2 Q18: Rectangle ABCD (AB=16, AD=12) + isosceles △DKM (DM=2AD=24)
// ---------------------------------------------------------------------------
function drawS2Q18(ann) {
  const A = [68, 175], B = [68, 95], C = [175, 95], D = [175, 175];
  const M = [375, 175], K = [275, 42];
  let s = `
    <rect x="68" y="95" width="107" height="80" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <polygon points="${D.join(',')} ${K.join(',')} ${M.join(',')}" fill="${ann ? '#EFF6FF' : 'none'}" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${K[0]}" y2="${K[1]}" stroke="${ann ? '#1D4ED8' : '#64748B'}" stroke-width="1.8" stroke-dasharray="${ann ? 'none' : '4,4'}"/>
    <text x="${A[0] - 14}" y="${A[1] + 15}" font-size="12.5" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] + 2}" font-size="12.5" font-weight="700">B</text>
    <text x="${C[0] - 14}" y="${C[1] - 6}" font-size="12.5" font-weight="700">C</text>
    <text x="${D[0] - 4}" y="${D[1] + 16}" font-size="12.5" font-weight="700">D</text>
    <text x="${K[0] - 4}" y="${K[1] - 8}" font-size="12.5" font-weight="700">K</text>
    <text x="${M[0] + 6}" y="${M[1] + 14}" font-size="12.5" font-weight="700">M</text>
    <text x="120" y="192" font-size="11" fill="#475569">12</text>
    <text x="45" y="138" font-size="11" fill="#475569">16</text>
    <text x="275" y="192" font-size="11" fill="#475569">DM = 24</text>
  `;
  if (ann) {
    s += `
      <line x1="${K[0]}" y1="${K[1]}" x2="${K[0]}" y2="175" stroke="#047857" stroke-width="2" stroke-dasharray="4,4"/>
      <text x="${K[0] + 6}" y="130" font-size="11" font-weight="700" fill="#047857">KH = 32</text>
      <text x="220" y="22" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">AM = 12+24 = 36 · Подібність ⇒ KH = 32 · CK = 20</text>
    `;
  }
  return wrap(s, W, H, 'Прямокутник ABCD та рівнобедрений трикутник DKM');
}
save('2026_s2_q18_clean.svg', drawS2Q18(false));
save('2026_s2_q18_ann.svg', drawS2Q18(true));

// ---------------------------------------------------------------------------
// 15) 2026_session2 Q21: Cylinder + rectangular parallelepiped (9×12, d=39)
// ---------------------------------------------------------------------------
function drawS2Q21(ann) {
  let s = `
    <!-- Parallelepiped -->
    <polygon points="80,190 165,212 225,188 140,166" fill="#F1F5F9" stroke="#0F172A" stroke-width="1.8"/>
    <rect x="80" y="88" width="85" height="102" fill="none" stroke="#0F172A" stroke-width="1.8" opacity="0.25"/>
    <line x1="80" y1="190" x2="80" y2="82" stroke="#0F172A" stroke-width="2"/>
    <line x1="165" y1="212" x2="165" y2="104" stroke="#0F172A" stroke-width="2"/>
    <line x1="225" y1="188" x2="225" y2="80" stroke="#0F172A" stroke-width="2"/>
    <line x1="140" y1="166" x2="140" y2="58" stroke="#475569" stroke-width="1.4" stroke-dasharray="4,4"/>
    <polygon points="80,82 165,104 225,80 140,58" fill="none" stroke="#0F172A" stroke-width="2"/>
    <text x="115" y="216" font-size="11" fill="#334155">9</text>
    <text x="200" y="210" font-size="11" fill="#334155">12</text>
    <!-- Cylinder -->
    <ellipse cx="325" cy="192" rx="44" ry="15" fill="#F1F5F9" stroke="#0F172A" stroke-width="2"/>
    <line x1="281" y1="192" x2="281" y2="112" stroke="#0F172A" stroke-width="2"/>
    <line x1="369" y1="192" x2="369" y2="112" stroke="#0F172A" stroke-width="2"/>
    <ellipse cx="325" cy="112" rx="44" ry="15" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
  `;
  if (ann) {
    s += `
      <line x1="80" y1="190" x2="225" y2="80" stroke="#B45309" stroke-width="2.2"/>
      <text x="132" y="138" font-size="11.5" font-weight="700" fill="#B45309">d=39</text>
      <line x1="281" y1="112" x2="369" y2="112" stroke="#1D4ED8" stroke-width="2"/>
      <text x="325" y="106" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">D=15 (R=7,5)</text>
      <text x="380" y="158" font-size="11" font-weight="700" fill="#047857">H=24</text>
      <text x="220" y="28" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">AC=15, Hₚ=36 ⇒ Hц=24, R=7,5 ⇒ V/π = 7,5²·24 = 1350</text>
    `;
  }
  return wrap(s, W, H, 'Паралелепіпед і циліндр');
}
save('2026_s2_q21_clean.svg', drawS2Q21(false));
save('2026_s2_q21_ann.svg', drawS2Q21(true));

// ---------------------------------------------------------------------------
// 16) 2026_demo Q1: Cinema 5 halls chart
// ---------------------------------------------------------------------------
const d26q1Bars = [
  { label: 'Білий', v: 55 },
  { label: 'Синій', v: 40 },
  { label: 'Жовтий', v: 35 },
  { label: 'Зелений', v: 20 },
  { label: 'Чорний', v: 45 },
];
save('2026_demo_q1_clean.svg', makeBarChart('Відвідуваність залів кінотеатру', 'Кількість глядачів у кожному залі', d26q1Bars, null));
save('2026_demo_q1_ann.svg', makeBarChart(
  'Відвідуваність залів кінотеатру',
  'Різниця між Білим і Зеленим залами',
  d26q1Bars.map((b, i) => ({ ...b, hi: i === 0 || i === 3, showVal: i === 0 || i === 3 })),
  '55 − 20 = 35 глядачів'
));

// ---------------------------------------------------------------------------
// 17) 2026_demo Q2: Ladder BC against wall AB, ext ∠KBC=162°, find ∠BCA
// ---------------------------------------------------------------------------
function drawDemoQ2(ann) {
  const A = [150, 212], C = [325, 212], B = [150, 88], K = [150, 34];
  let s = `
    <line x1="90" y1="212" x2="360" y2="212" stroke="#475569" stroke-width="2"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${K[0]}" y2="${K[1]}" stroke="#0F172A" stroke-width="3"/>
    <line x1="${B[0]}" y1="${B[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#1D4ED8" stroke-width="3.2"/>
    <rect x="${A[0]}" y="${A[1] - 12}" width="12" height="12" fill="none" stroke="#0F172A" stroke-width="1.5"/>
    <text x="${A[0] - 18}" y="${A[1] + 5}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 18}" y="${B[1] + 4}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 5}" font-size="13.5" font-weight="700">C</text>
    <text x="${K[0] - 18}" y="${K[1] + 8}" font-size="13.5" font-weight="700">K</text>
    <text x="${B[0] + 18}" y="${B[1] - 12}" font-size="12" font-weight="700" fill="#B45309">162°</text>
  `;
  if (ann) {
    s += `
      <text x="${B[0] + 8}" y="${B[1] + 34}" font-size="12" font-weight="700" fill="#047857">18°</text>
      <text x="${C[0] - 48}" y="${C[1] - 10}" font-size="12.5" font-weight="700" fill="#1D4ED8">72°</text>
      <text x="275" y="40" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">∠ABC = 180° − 162° = 18°</text>
      <text x="275" y="58" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1D4ED8">∠BCA = 90° − 18° = 72°</text>
    `;
  }
  return wrap(s, W, H, 'Драбина біля стіни');
}
save('2026_demo_q2_clean.svg', drawDemoQ2(false));
save('2026_demo_q2_ann.svg', drawDemoQ2(true));

// ---------------------------------------------------------------------------
// 18) 2026_demo Q6 graphic options A–D (parabolas: Д is always y > 0)
// ---------------------------------------------------------------------------
const q6OptDefs = [
  { id: 'a', fn: (x) => -x * x + 1, lbl: 'А' },
  { id: 'b', fn: (x) => x * x - 1, lbl: 'Б' },
  { id: 'v', fn: (x) => x * x, lbl: 'В' },
  { id: 'g', fn: (x) => -x * x - 0.8, lbl: 'Г' },
  { id: 'd', fn: (x) => 0.7 * x * x + 0.9, lbl: 'Д' },
];
q6OptDefs.forEach(({ id, fn }) => {
  const ox = 85, oy = 64, ux = 22, uy = 18;
  const pts = [];
  for (let x = -2.4; x <= 2.41; x += 0.15) {
    const y = fn(x);
    if (y > -2.6 && y < 3.1) pts.push(`${(ox + x * ux).toFixed(1)},${(oy - y * uy).toFixed(1)}`);
  }
  const svg = wrap(`
    <line x1="16" y1="${oy}" x2="154" y2="${oy}" stroke="#64748B" stroke-width="1.2"/>
    <line x1="${ox}" y1="104" x2="${ox}" y2="12" stroke="#64748B" stroke-width="1.2"/>
    <text x="150" y="${oy - 4}" font-size="10" font-style="italic" fill="#334155">x</text>
    <text x="${ox + 5}" y="20" font-size="10" font-style="italic" fill="#334155">y</text>
    <polyline points="${pts.join(' ')}" fill="none" stroke="#1D4ED8" stroke-width="2.2"/>
  `, 170, 112, `Графік варіант ${id}`);
  save(`2026_demo_q6_${id}.svg`, svg);
});

// ---------------------------------------------------------------------------
// 19) 2026_demo Q10: Arbitrary triangle ABC with median AM
// ---------------------------------------------------------------------------
function drawDemoQ10(ann) {
  const A = [155, 58], B = [95, 200], C = [355, 200];
  const M = [(B[0] + C[0]) / 2, 200];
  let s = `
    ${ann ? `<polygon points="${A.join(',')} ${B.join(',')} ${M.join(',')}" fill="#DBEAFE" opacity="0.75"/><polygon points="${A.join(',')} ${M.join(',')} ${C.join(',')}" fill="#D1FAE5" opacity="0.75"/>` : ''}
    <polygon points="${A.join(',')} ${B.join(',')} ${C.join(',')}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${M[0]}" y2="${M[1]}" stroke="#1D4ED8" stroke-width="2.2"/>
    <text x="${A[0] - 4}" y="${A[1] - 10}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 16}" y="${B[1] + 6}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 6}" font-size="13.5" font-weight="700">C</text>
    <text x="${M[0] - 5}" y="${M[1] + 18}" font-size="13.5" font-weight="700" fill="#1D4ED8">M</text>
    <line x1="${(B[0] + M[0]) / 2}" y1="194" x2="${(B[0] + M[0]) / 2}" y2="206" stroke="#0F172A" stroke-width="2"/>
    <line x1="${(C[0] + M[0]) / 2}" y1="194" x2="${(C[0] + M[0]) / 2}" y2="206" stroke="#0F172A" stroke-width="2"/>
  `;
  if (ann) {
    s += `<text x="220" y="26" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">BM = MC · S(△ABM) = S(△AMC) · I та III правильні</text>`;
  }
  return wrap(s, W, H, 'Медіана AM трикутника ABC');
}
save('2026_demo_q10_clean.svg', drawDemoQ10(false));
save('2026_demo_q10_ann.svg', drawDemoQ10(true));

// ---------------------------------------------------------------------------
// 20) 2026_demo Q12: Area bounded by y=2^x, y=2, x=0
// ---------------------------------------------------------------------------
save('2026_demo_q12_clean.svg', drawIntegralExp(false, 'y = 2ˣ', '', 2, 2, true));
save('2026_demo_q12_ann.svg', drawIntegralExp(true, 'y = 2ˣ', 'S = ∫₀¹ (2 − 2ˣ) dx', 2, 2, true));

// ---------------------------------------------------------------------------
// 21) 2026_demo Q15: Circle ∠ACB=30°, minor arc AB=25
// ---------------------------------------------------------------------------
function drawDemoQ15(ann) {
  const cx = 220, cy = 136, r = 82;
  const ang = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const A = ang(60), B = ang(120), C = ang(-85);
  let s = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0F172A" stroke-width="2"/>
    <path d="M ${B[0]},${B[1]} A ${r},${r} 0 0 0 ${A[0]},${A[1]}" fill="none" stroke="#1D4ED8" stroke-width="4"/>
    <line x1="${C[0]}" y1="${C[1]}" x2="${A[0]}" y2="${A[1]}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${C[0]}" y1="${C[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#0F172A" stroke-width="2"/>
    <text x="${A[0] + 6}" y="${A[1] + 14}" font-size="13" font-weight="700">A</text>
    <text x="${B[0] - 16}" y="${B[1] + 14}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] - 4}" y="${C[1] - 10}" font-size="13" font-weight="700">C</text>
    <text x="${cx}" y="236" font-size="12" font-weight="700" text-anchor="middle" fill="#1D4ED8">дуга AB = 25</text>
    <text x="${C[0] - 10}" y="${C[1] + 34}" font-size="11.5" font-weight="700" fill="#B45309">30°</text>
  `;
  if (ann) {
    s += `
      <line x1="${cx}" y1="${cy}" x2="${A[0]}" y2="${A[1]}" stroke="#047857" stroke-width="2" stroke-dasharray="4,4"/>
      <line x1="${cx}" y1="${cy}" x2="${B[0]}" y2="${B[1]}" stroke="#047857" stroke-width="2" stroke-dasharray="4,4"/>
      <circle cx="${cx}" cy="${cy}" r="3" fill="#047857"/><text x="${cx + 7}" y="${cy + 4}" font-size="12" font-weight="700" fill="#047857">O</text>
      <text x="${cx}" y="${cy + 30}" font-size="12" font-weight="700" text-anchor="middle" fill="#047857">60°</text>
      <text x="220" y="24" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">∠AOB = 2·30° = 60° = ⅙ кола ⇒ L = 25·6 = 150</text>
    `;
  }
  return wrap(s, W, H, 'Вписаний кут ACB=30° і дуга AB=25');
}
save('2026_demo_q15_clean.svg', drawDemoQ15(false));
save('2026_demo_q15_ann.svg', drawDemoQ15(true));

// ---------------------------------------------------------------------------
// 22) 2026_demo Q18: Right trapezoid ABCD, AB=BC=25, AC=40, CD=24, AD=32, O mid AC
// ---------------------------------------------------------------------------
function drawDemoQ18(ann) {
  const A = [90, 200], D = [330, 200], C = [330, 62], B = [170, 62]; // scaled clean
  const O = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
  let s = `
    <polygon points="${A.join(',')} ${B.join(',')} ${C.join(',')} ${D.join(',')}" fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#1D4ED8" stroke-width="2"/>
    <circle cx="${O[0]}" cy="${O[1]}" r="3.5" fill="#1D4ED8"/>
    <rect x="${D[0] - 11}" y="${D[1] - 11}" width="11" height="11" fill="none" stroke="#0F172A" stroke-width="1.4"/>
    <text x="${A[0] - 16}" y="${A[1] + 6}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 2}" font-size="13.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="13.5" font-weight="700">D</text>
    <text x="${O[0] - 4}" y="${O[1] - 10}" font-size="12.5" font-weight="700" fill="#1D4ED8">O</text>
    <text x="${C[0] + 10}" y="138" font-size="11.5" font-weight="700" fill="#475569">24</text>
    <text x="${O[0] + 22}" y="${O[1] + 20}" font-size="11.5" font-weight="700" fill="#1D4ED8">AC=40</text>
  `;
  if (ann) {
    s += `
      <line x1="${B[0]}" y1="${B[1]}" x2="${O[0]}" y2="${O[1]}" stroke="#047857" stroke-width="2" stroke-dasharray="4,4"/>
      <text x="210" y="232" font-size="12" font-weight="700" text-anchor="middle" fill="#047857">AD = √(40² − 24²) = 32 · AO = 20 · AB = BC = 25</text>
      <text x="210" y="28" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">BO ⊥ AC у рівнобедреному △ABC: BO=15, AB=√(20²+15²)=25</text>
    `;
  }
  return wrap(s, W, H, 'Трапеція ABCD з AB=BC');
}
save('2026_demo_q18_clean.svg', drawDemoQ18(false));
save('2026_demo_q18_ann.svg', drawDemoQ18(true));

// ---------------------------------------------------------------------------
// 23) 2022_demo Q3: Parallelogram ABCD, B on MC, ∠MBA=25°
// ---------------------------------------------------------------------------
function draw22Q3(ann) {
  const A = [90, 195], D = [285, 195], C = [335, 88], B = [140, 88], M = [55, 88];
  let s = `
    <polygon points="${A.join(',')} ${B.join(',')} ${C.join(',')} ${D.join(',')}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <line x1="${M[0]}" y1="${M[1]}" x2="${B[0]}" y2="${B[1]}" stroke="#0F172A" stroke-width="2.2"/>
    <text x="${A[0] - 16}" y="${A[1] + 6}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 4}" y="${B[1] - 10}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="13.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 6}" font-size="13.5" font-weight="700">D</text>
    <text x="${M[0] - 16}" y="${M[1] + 4}" font-size="13.5" font-weight="700">M</text>
    <text x="${B[0] - 42}" y="${B[1] + 22}" font-size="12" font-weight="700" fill="#B45309">25°</text>
  `;
  if (ann) {
    s += `
      <text x="${B[0] + 10}" y="${B[1] + 22}" font-size="12" font-weight="700" fill="#1D4ED8">155°</text>
      <text x="${D[0] - 32}" y="${D[1] - 12}" font-size="12" font-weight="700" fill="#1D4ED8">155°</text>
      <text x="220" y="28" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">∠ABC = 180° − 25° = 155° · ∠CDA = ∠ABC = 155°</text>
    `;
  }
  return wrap(s, W, H, 'Паралелограм ABCD');
}
save('2022_demo_q3_clean.svg', draw22Q3(false));
save('2022_demo_q3_ann.svg', draw22Q3(true));

// ---------------------------------------------------------------------------
// 24) 2022_demo Q6: Parabola y=x², point P and symmetric N across Oy
// ---------------------------------------------------------------------------
function draw22Q6(ann) {
  const ox = 220, oy = 188, ux = 34, uy = 24;
  const pt = (x, y) => [ox + x * ux, oy - y * uy];
  let s = gridBg(ox - 4 * ux, oy - 6 * uy, 8 * ux, 7 * uy, 28);
  s += `
    <line x1="65" y1="${oy}" x2="375" y2="${oy}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${ox}" y1="226" x2="${ox}" y2="28" stroke="#334155" stroke-width="1.5"/>
    <text x="372" y="${oy - 6}" font-size="11.5" font-style="italic" font-weight="700">x</text>
    <text x="${ox + 8}" y="38" font-size="11.5" font-style="italic" font-weight="700">y</text>
  `;
  const [px, py] = pt(2, 4);
  const [nx, ny] = pt(-2, 4);
  if (ann) {
    const curve = [];
    for (let x = -2.4; x <= 2.41; x += 0.1) curve.push(pt(x, x * x).join(','));
    s += `<polyline points="${curve.join(' ')}" fill="none" stroke="#1D4ED8" stroke-width="2.2" stroke-dasharray="5,4"/>`;
    s += `<line x1="${nx}" y1="${ny}" x2="${px}" y2="${py}" stroke="#047857" stroke-width="1.6" stroke-dasharray="4,4"/>`;
    s += `<text x="220" y="22" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">y=x² симетрична осі Oy ⇒ P(x;y) ↔ N(−x;y)</text>`;
  }
  const dots = [['P', 2, 4, '#047857'], ['N', -2, 4, ann ? '#1D4ED8' : '#475569'], ['K', -2, 2, '#475569'], ['L', -1, 4, '#475569'], ['M', -3, 3, '#475569'], ['Q', 1, 3, '#475569']];
  dots.forEach(([l, x, y, c]) => {
    const [dx, dy] = pt(x, y);
    s += `<circle cx="${dx}" cy="${dy}" r="${c === '#1D4ED8' || c === '#047857' ? 5 : 4}" fill="${c}"/><text x="${dx + 8}" y="${dy + 4}" font-size="12" font-weight="700" fill="${c}">${l}</text>`;
  });
  return wrap(s, W, H, 'Точки навколо параболи y=x²');
}
save('2022_demo_q6_clean.svg', draw22Q6(false));
save('2022_demo_q6_ann.svg', draw22Q6(true));

// ---------------------------------------------------------------------------
// 25) 2022_demo Q10: Arbitrary trapezoid ABCD (BC ∥ AD)
// ---------------------------------------------------------------------------
function draw22Q10(ann) {
  const A = [90, 200], D = [350, 200], C = [275, 86], B = [135, 86];
  let s = `
    <polygon points="${A.join(',')} ${B.join(',')} ${C.join(',')} ${D.join(',')}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <text x="${A[0] - 16}" y="${A[1] + 5}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 4}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] - 4}" font-size="13.5" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 5}" font-size="13.5" font-weight="700">D</text>
  `;
  if (ann) {
    s += `
      <line x1="${A[0]}" y1="${A[1]}" x2="${C[0]}" y2="${C[1]}" stroke="#1D4ED8" stroke-width="2"/>
      <line x1="${B[0]}" y1="${B[1]}" x2="${D[0]}" y2="${D[1]}" stroke="#DC2626" stroke-width="1.6" stroke-dasharray="5,4"/>
      <text x="220" y="28" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">I: ∠A+∠B=180° ✓ · II: ∠BCA=∠CAD ✓ · III: AC ≠ BD ✗</text>
    `;
  }
  return wrap(s, W, H, 'Довільна трапеція ABCD');
}
save('2022_demo_q10_clean.svg', draw22Q10(false));
save('2022_demo_q10_ann.svg', draw22Q10(true));

// ---------------------------------------------------------------------------
// 26) 2022_demo Q17: Right △ABC, AC=12, AB=20, BC=16, R=10, CH=9.6
// ---------------------------------------------------------------------------
function draw22Q17(ann) {
  const C = [110, 196], A = [110, 68], B = [322, 196];
  const Hpt = [186, 114];
  let s = `
    <polygon points="${A.join(',')} ${B.join(',')} ${C.join(',')}" fill="none" stroke="#0F172A" stroke-width="2.2"/>
    <rect x="${C[0]}" y="${C[1] - 12}" width="12" height="12" fill="none" stroke="#0F172A" stroke-width="1.4"/>
    <text x="${A[0] - 16}" y="${A[1] + 2}" font-size="13.5" font-weight="700">A</text>
    <text x="${B[0] + 6}" y="${B[1] + 5}" font-size="13.5" font-weight="700">B</text>
    <text x="${C[0] - 16}" y="${C[1] + 6}" font-size="13.5" font-weight="700">C</text>
    <text x="84" y="138" font-size="12" font-weight="700" fill="#475569">12</text>
    <text x="225" y="122" font-size="12" font-weight="700" fill="#475569">20</text>
  `;
  if (ann) {
    s += `
      <line x1="${C[0]}" y1="${C[1]}" x2="${Hpt[0]}" y2="${Hpt[1]}" stroke="#047857" stroke-width="2.2"/>
      <text x="${Hpt[0] + 6}" y="${Hpt[1] - 6}" font-size="12" font-weight="700" fill="#047857">H</text>
      <text x="215" y="216" font-size="12" font-weight="700" text-anchor="middle" fill="#1D4ED8">BC = √(20²−12²) = 16</text>
      <text x="220" y="26" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">BC = 16 · R = 20/2 = 10 · CH = (12·16)/20 = 9,6</text>
    `;
  }
  return wrap(s, W, H, 'Прямокутний трикутник ABC');
}
save('2022_demo_q17_clean.svg', draw22Q17(false));
save('2022_demo_q17_ann.svg', draw22Q17(true));

// ---------------------------------------------------------------------------
// 27) 2022_demo Q18: Regular square pyramid SABCD, ∠SCO=30°, AO=√6
// ---------------------------------------------------------------------------
function draw22Q18(ann) {
  const S = [220, 48], A = [108, 198], D = [258, 212], C = [332, 166], B = [182, 152], O = [220, 182];
  const seg = (p, q, st = '#0F172A', sw = 2, d = '') =>
    `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${st}" stroke-width="${sw}" ${d ? `stroke-dasharray="${d}"` : ''}/>`;
  let s = `
    ${seg(A, B, '#475569', 1.5, '5,4')}${seg(B, C, '#475569', 1.5, '5,4')}${seg(S, B, '#475569', 1.5, '5,4')}
    ${seg(A, D)}${seg(D, C)}${seg(S, A)}${seg(S, D)}${seg(S, C)}
    ${seg(A, C, '#94A3B8', 1.4, '4,4')}${seg(B, D, '#94A3B8', 1.4, '4,4')}
    ${seg(S, O, ann ? '#1D4ED8' : '#475569', ann ? 2.4 : 1.5, ann ? '' : '4,4')}
    <text x="${S[0] - 4}" y="${S[1] - 10}" font-size="13" font-weight="700">S</text>
    <text x="${A[0] - 14}" y="${A[1] + 5}" font-size="13" font-weight="700">A</text>
    <text x="${B[0] - 14}" y="${B[1] - 2}" font-size="13" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 4}" font-size="13" font-weight="700">C</text>
    <text x="${D[0] + 6}" y="${D[1] + 12}" font-size="13" font-weight="700">D</text>
    <text x="${O[0] + 5}" y="${O[1] + 15}" font-size="12" font-weight="700">O</text>
    <text x="${C[0] - 32}" y="${C[1] + 12}" font-size="11" font-weight="700" fill="#B45309">30°</text>
  `;
  if (ann) {
    s += `
      <text x="${O[0] - 24}" y="122" font-size="11.5" font-weight="700" fill="#1D4ED8">SO=√2</text>
      <text x="150" y="120" font-size="11.5" font-weight="700" fill="#047857">AS=2√2</text>
      <text x="220" y="24" font-size="12" font-weight="700" text-anchor="middle" fill="#1E40AF">AC=2√6 · SO=√6·tg30°=√2 · AS=√(6+2)=2√2</text>
    `;
  }
  return wrap(s, W, H, 'Правильна чотирикутна піраміда SABCD');
}
save('2022_demo_q18_clean.svg', draw22Q18(false));
save('2022_demo_q18_ann.svg', draw22Q18(true));

// ---------------------------------------------------------------------------
// 28) 2022_demo Q20: Straight prism, rhombus base diagonals 6, 8, prism diagonal 10
// ---------------------------------------------------------------------------
function draw22Q20(ann) {
  const A = [120, 198], B = [220, 168], C = [320, 198], D = [220, 228];
  const sh = (p) => [p[0], p[1] - 115];
  const A1 = sh(A), B1 = sh(B), C1 = sh(C), D1 = sh(D);
  const seg = (p, q, st = '#0F172A', sw = 2, d = '') =>
    `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${st}" stroke-width="${sw}" ${d ? `stroke-dasharray="${d}"` : ''}/>`;
  let s = `
    ${seg(A, B, '#475569', 1.5, '5,4')}${seg(B, C, '#475569', 1.5, '5,4')}${seg(B, B1, '#475569', 1.5, '5,4')}
    ${seg(A, D)}${seg(D, C)}${seg(A, A1)}${seg(C, C1)}${seg(D, D1)}
    ${seg(A1, B1)}${seg(B1, C1)}${seg(C1, D1)}${seg(D1, A1)}
    <text x="${A[0] - 16}" y="${A[1] + 5}" font-size="12.5" font-weight="700">A</text>
    <text x="${B[0] + 6}" y="${B[1] - 4}" font-size="12.5" font-weight="700">B</text>
    <text x="${C[0] + 6}" y="${C[1] + 5}" font-size="12.5" font-weight="700">C</text>
    <text x="${D[0] - 4}" y="${D[1] + 17}" font-size="12.5" font-weight="700">D</text>
    <text x="${B1[0] - 4}" y="${B1[1] - 8}" font-size="12.5" font-weight="700">B₁</text>
  `;
  if (ann) {
    s += `
      ${seg(B, D, '#047857', 2, '4,4')}
      ${seg(A, C, '#94A3B8', 1.5, '4,4')}
      ${seg(B1, D, '#1D4ED8', 2.6)}
      <text x="234" y="132" font-size="11.5" font-weight="700" fill="#1D4ED8">B₁D=10</text>
      <text x="190" y="210" font-size="11" font-weight="700" fill="#047857">BD=6</text>
      <text x="220" y="24" font-size="11.5" font-weight="700" text-anchor="middle" fill="#1E40AF">a=√(3²+4²)=5 · H=√(10²−6²)=8 · Sб=4·5·8=160</text>
    `;
  }
  return wrap(s, W, H, 'Пряма призма з ромбом в основі');
}
save('2022_demo_q20_clean.svg', draw22Q20(false));
save('2022_demo_q20_ann.svg', draw22Q20(true));

console.log(`Generated ${fs.readdirSync(OUT).length} SVG diagrams in public/diagrams/`);
