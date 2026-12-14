// Maatlijnen in de 3D-weergave (knop Maten): de buitenmaten (breedte, diepte, hoogte) en, bij een boog of portaal, de
// doorgang (vrije breedte tussen de poten en vrije hoogte eronder). De lange zijde van boven gezien is de breedte, ook
// als de constructie schuin op het plan staat. Wereld van three.js: y omhoog, de grond op y = 0.
//
// metingen(T, groep) rekent (zonder three-lijnen, testbaar); matenGroep(T, groep, opties) tekent ze.

const komma = (v) => `${(Math.round(v * 100) / 100).toFixed(2).replace('.', ',')} m`;

// Hoeken van de omhullende doos van elk mesh, in wereldcoördinaten.
function stukken(T, groep) {
  groep.updateMatrixWorld(true); const uit = []; const v = new T.Vector3();
  groep.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    if (o.material && (o.material.visible === false || (o.material.transparent && (o.material.opacity ?? 1) < 0.05))) return; // klikvlakken
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox; if (!b || b.isEmpty()) return; const hoeken = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) hoeken.push(v.set(x, y, z).applyMatrix4(o.matrixWorld).toArray());
    uit.push(hoeken);
  });
  return uit;
}

export function metingen(T, groep) {
  const st = stukken(T, groep); if (!st.length) return null;
  const pts = st.flat();
  // Richting van de kleinste omhullende rechthoek van boven (per graad).
  let best = null;
  for (let g = 0; g < 180; g += 1) {
    const r = (g * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
    for (const [x, , z] of pts) { const xr = x * c - z * s; const zr = x * s + z * c; if (xr < a0) a0 = xr; if (xr > a1) a1 = xr; if (zr < b0) b0 = zr; if (zr > b1) b1 = zr; }
    const opp = (a1 - a0) * (b1 - b0); if (!best || opp < best.opp - 1e-9) best = { r, opp, lx: a1 - a0, lz: b1 - b0 };
  }
  const c = Math.cos(best.r); const s = Math.sin(best.r);
  // Assen in de wereld: u = lange zijde, w = korte zijde (horizontaal).
  let u = [c, -s]; let w = [s, c]; if (best.lz > best.lx) { const t = u; u = w; w = [-t[0], -t[1]]; }
  const U = (p) => p[0] * u[0] + p[2] * u[1]; const W = (p) => p[0] * w[0] + p[2] * w[1];
  let u0 = Infinity; let u1 = -Infinity; let w0 = Infinity; let w1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const p of pts) { u0 = Math.min(u0, U(p)); u1 = Math.max(u1, U(p)); w0 = Math.min(w0, W(p)); w1 = Math.max(w1, W(p)); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  y0 = Math.max(0, Math.min(y0, 0.02));
  // Doorgang: op 1 m hoogte de grootste vrije strook tussen twee stukken (niet aan de buitenkant), dan de vrije hoogte
  // tot het laagste stuk erboven. Platen op de grond (lager dan 6 cm) tellen niet.
  const dozen = st.map((h) => { let a = Infinity; let b = -Infinity; let lo = Infinity; let hi = -Infinity; for (const p of h) { a = Math.min(a, U(p)); b = Math.max(b, U(p)); lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } return { a, b, lo, hi }; }).filter((d) => d.hi > 0.06);
  const opH = 1;
  const bezet = dozen.filter((d) => d.lo <= opH && d.hi >= opH).map((d) => [d.a, d.b]).sort((p, q) => p[0] - q[0]);
  let doorgang = null;
  if (bezet.length >= 2) {
    const samen = []; for (const [a, b] of bezet) { const l = samen[samen.length - 1]; if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], b); else samen.push([a, b]); }
    for (let i = 1; i < samen.length; i++) {
      const a = samen[i - 1][1]; const b = samen[i][0]; if (b - a < 0.5) continue;
      const boven = dozen.filter((d) => d.lo > opH && d.b > a + 0.01 && d.a < b - 0.01).map((d) => d.lo);
      const h = boven.length ? Math.min(...boven) : null;
      if (!doorgang || b - a > doorgang.b - doorgang.a) doorgang = { a, b, h };
    }
  }
  return { u, w, u0, u1, w0, w1, y0, y1, breedte: u1 - u0, diepte: w1 - w0, hoogte: y1 - y0, doorgang };
}

// Label als sprite: witte tekst op blauw, altijd leesbaar (geen diepte).
function label(T, tekst, maat, licht = false) {
  const c = document.createElement('canvas'); const x = c.getContext('2d'); const f = 44; x.font = `600 ${f}px 'IBM Plex Sans', system-ui, sans-serif`;
  const bw = Math.ceil(x.measureText(tekst).width) + 28; c.width = bw; c.height = f + 24;
  x.font = `600 ${f}px 'IBM Plex Sans', system-ui, sans-serif`;
  x.fillStyle = licht ? '#FFFFFF' : '#2563EB'; x.fillRect(0, 0, c.width, c.height); if (licht) { x.strokeStyle = '#2563EB'; x.lineWidth = 4; x.strokeRect(2, 2, c.width - 4, c.height - 4); }
  x.fillStyle = licht ? '#0E1A33' : '#FFFFFF'; x.textBaseline = 'middle'; x.fillText(tekst, 14, c.height / 2 + 2);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tx, depthTest: false, depthWrite: false })); sp.renderOrder = 1001;
  sp.scale.set((maat * c.width) / c.height, maat, 1); return sp;
}

export function matenGroep(T, groep, { buiten = true, doorgang = true } = {}) {
  const m = metingen(T, groep); const g = new T.Group(); g.name = 'maten'; if (!m) return g;
  const R = Math.max(m.breedte, m.diepte, m.hoogte); const off = Math.max(0.25, R * 0.06); const tik = off * 0.4; const maat = Math.max(0.16, R * 0.035);
  const lijnMat = new T.LineBasicMaterial({ color: '#2563EB', depthTest: false, depthWrite: false });
  const stip = new T.LineDashedMaterial({ color: '#2563EB', dashSize: maat * 0.5, gapSize: maat * 0.35, depthTest: false, depthWrite: false });
  // Punt in de wereld uit (u, w, y).
  const P = (uu, ww, y) => new T.Vector3(m.u[0] * uu + m.w[0] * ww, y, m.u[1] * uu + m.w[1] * ww);
  const lijn = (a, b, mat = lijnMat) => { const l = new T.Line(new T.BufferGeometry().setFromPoints([a, b]), mat); if (mat === stip) l.computeLineDistances(); l.renderOrder = 1000; g.add(l); };
  const maatlijn = (a, b, dir, tekst, licht = false) => {
    lijn(a, b); lijn(a.clone().addScaledVector(dir, -tik), a.clone().addScaledVector(dir, tik)); lijn(b.clone().addScaledVector(dir, -tik), b.clone().addScaledVector(dir, tik));
    const sp = label(T, tekst, maat, licht); sp.position.copy(a).add(b).multiplyScalar(0.5); g.add(sp);
  };
  const omhoog = new T.Vector3(0, 1, 0); const zij = P(0, 1, 0).sub(P(0, 0, 0)).normalize();
  if (buiten) {
    maatlijn(P(m.u0, m.w0 - off, m.y1 + off), P(m.u1, m.w0 - off, m.y1 + off), omhoog, `Breedte ${komma(m.breedte)}`);
    maatlijn(P(m.u1 + off, m.w0 - off, m.y0), P(m.u1 + off, m.w0 - off, m.y1), zij, `Hoogte ${komma(m.hoogte)}`);
    if (m.diepte > 0.15) maatlijn(P(m.u1 + off, m.w0, m.y0), P(m.u1 + off, m.w1, m.y0), omhoog, `Diepte ${komma(m.diepte)}`);
  }
  if (doorgang && m.doorgang) {
    const d = m.doorgang; const wm = (m.w0 + m.w1) / 2;
    maatlijn(P(d.a, wm, 0.15), P(d.b, wm, 0.15), omhoog, `Doorgang ${komma(d.b - d.a)}`, true);
    if (d.h != null) {
      const um = (d.a + d.b) / 2; lijn(P(um, wm, m.y0), P(um, wm, d.h), stip);
      lijn(P(um - tik, wm, d.h), P(um + tik, wm, d.h));
      const sp = label(T, `Vrije hoogte ${komma(d.h - m.y0)}`, maat, true); sp.position.copy(P(um, wm, (m.y0 + d.h) / 2)); g.add(sp);
    }
  }
  return g;
}
