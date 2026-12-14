// Draait de groep rond de verticale as zodat de kleinste omhullende rechthoek van boven recht staat, met de lange
// zijde langs x. Hoeken per graad; enkel een deel van de punten (hoogstens 4000) om het snel te houden.
export function rechtZetten(T, groep) {
  groep.updateMatrixWorld(true); const pts = []; const v = new T.Vector3();
  groep.traverse((o) => { const a = o.isMesh && o.geometry?.attributes?.position; if (!a) return; const stap = Math.max(1, Math.floor(a.count / 400)); for (let i = 0; i < a.count; i += stap) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pts.push([v.x, v.z]); } });
  const p2 = pts.length > 4000 ? pts.filter((_, i) => i % Math.ceil(pts.length / 4000) === 0) : pts; if (p2.length < 3) return 0;
  let best = null;
  for (let g = 0; g < 180; g += 1) {
    const r = (g * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); let x0 = Infinity; let x1 = -Infinity; let z0 = Infinity; let z1 = -Infinity;
    for (const [x, z] of p2) { const xr = x * c - z * s; const zr = x * s + z * c; if (xr < x0) x0 = xr; if (xr > x1) x1 = xr; if (zr < z0) z0 = zr; if (zr > z1) z1 = zr; }
    const opp = (x1 - x0) * (z1 - z0); if (!best || opp < best.opp - 1e-6) best = { g, opp, lx: x1 - x0, lz: z1 - z0 };
  }
  // Rotatie met hoek g rond y (van boven gezien); als de lange zijde dan langs z ligt, nog 90° erbij.
  let hoek = best.g + (best.lz > best.lx + 1e-6 ? 90 : 0); if (hoek > 90) hoek -= 180;
  if (Math.abs(hoek) < 0.5) return 0;
  groep.rotation.y += (-hoek * Math.PI) / 180; groep.updateMatrixWorld(true);
  return hoek;
}

// Eén nette PDF van een bouwer (tent of stelling): blad 1 met de 3D-weergave en het grondplan, blad 2 met de vier
// aanzichten. Alles komt uit dezelfde 3D-scène als in de bouwer: orthografische zichten met maatlijnen die uit de
// staanders (palen, spanten, stellingstaanders) volgen, plus de belangrijkste hoogtes.
import { jsPDF } from 'jspdf';
import './pdfNaam';
import { wereld, omkader, standpunt, passend } from './StellingDrieGL';

const MM_PX = 6; // pixels per mm in de beelden (± 150 dpi)
const fmt = (v, eenheid) => (eenheid === 'mm' ? String(Math.round(v * 1000)) : (Math.round(v * 100) / 100).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

// Staanders (verticale buizen) uit de scène: Mesh of InstancedMesh met een cilinder.
function staanders(T, groep) {
  const uit = []; const m4 = new T.Matrix4(); const p = new T.Vector3(); const q = new T.Quaternion(); const s = new T.Vector3(); const as = new T.Vector3();
  const neem = (mat) => { mat.decompose(p, q, s); as.set(0, 1, 0).applyQuaternion(q); if (Math.abs(as.y) < 0.985 || s.y < 0.6) return; uit.push({ x: p.x, z: p.z, top: p.y + s.y / 2 }); };
  groep.updateMatrixWorld(true);
  groep.traverse((o) => {
    if (o.geometry?.type !== 'CylinderGeometry' && !o.userData?.staaf) return;
    if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); neem(m4); } } else if (o.isMesh) neem(o.matrixWorld);
  });
  return uit;
}
const uniek = (lijst, tol = 0.03) => { const s = [...lijst].sort((a, b) => a - b); const u = []; for (const v of s) if (!u.length || v - u[u.length - 1] > tol) u.push(v); return u; };

// Doorsnede: waar de vlakken (wanden, panelen) het horizontale vlak op hoogte z snijden, als lijnstukken (three x, z).
function snedeLijnen(T, groep, z) {
  const uit = []; const a = new T.Vector3(); const b = new T.Vector3(); const c = new T.Vector3();
  groep.updateMatrixWorld(true);
  groep.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry?.type === 'CylinderGeometry' || o.userData?.staaf || o.geometry?.type === 'BoxGeometry' || !o.geometry?.attributes?.position) return;
    const pos = o.geometry.attributes.position; const idx = o.geometry.index; const n = idx ? idx.count : pos.count;
    const kl = o.material?.color ? `#${o.material.color.getHexString()}` : '#374151'; const op = o.material?.opacity ?? 1;
    for (let i = 0; i < n; i += 3) {
      const ia = idx ? idx.getX(i) : i; const ib = idx ? idx.getX(i + 1) : i + 1; const ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      const pts = []; for (const [p, q] of [[a, b], [b, c], [c, a]]) { if ((p.y - z) * (q.y - z) < 0) { const f = (z - p.y) / (q.y - p.y); pts.push([p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f]); } }
      if (pts.length === 2 && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) > 0.005) uit.push({ a: pts[0], b: pts[1], kl, op });
    }
  });
  return uit;
}

// Zichten. richting = waar de camera staat (three-coördinaten), op = boven in het beeld.
const ZICHTEN = {
  boven: { dir: [0, 1, 0], op: [0, 0, -1] },
  voor: { dir: [0, 0, 1], op: [0, 1, 0] }, // vanaf y < 0 (plan), kijkt naar +y
  achter: { dir: [0, 0, -1], op: [0, 1, 0] },
  links: { dir: [-1, 0, 0], op: [0, 1, 0] },
  rechts: { dir: [1, 0, 0], op: [0, 1, 0] },
};

// Een orthografisch beeld van de groep, passend in w × h mm, met de omzetting wereld → mm op het blad.
function ortho(T, rend, scene, groep, zicht, w, h, snede = null) {
  const z = ZICHTEN[zicht]; const box = new T.Box3().setFromObject(groep); const c = box.getCenter(new T.Vector3()); const r = box.getSize(new T.Vector3()).length();
  const dir = new T.Vector3(...z.dir); const op = new T.Vector3(...z.op); const rechts = new T.Vector3().crossVectors(op, dir).normalize();
  // Omvang in de richting van het beeld.
  const hoeken = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const zz of [box.min.z, box.max.z]) hoeken.push(new T.Vector3(x, y, zz));
  const hs = hoeken.map((v) => v.clone().sub(c).dot(rechts)); const vs = hoeken.map((v) => v.clone().sub(c).dot(op));
  const bw = Math.max(...hs) - Math.min(...hs); const bh = Math.max(...vs) - Math.min(...vs);
  const schaal = Math.min(w / (bw * 1.04 || 1), h / (bh * 1.04 || 1)); // mm per meter
  const pw = bw * 1.04 * schaal; const ph = bh * 1.04 * schaal; // beeld in mm
  const cam = new T.OrthographicCamera(-pw / schaal / 2, pw / schaal / 2, ph / schaal / 2, -ph / schaal / 2, 0.01, r * 10);
  const mid = c.clone().add(rechts.clone().multiplyScalar((Math.max(...hs) + Math.min(...hs)) / 2)).add(op.clone().multiplyScalar((Math.max(...vs) + Math.min(...vs)) / 2));
  cam.position.copy(mid).add(dir.clone().multiplyScalar(r * 3)); cam.up.copy(op); cam.lookAt(mid); cam.updateProjectionMatrix();
  rend.setSize(Math.round(pw * MM_PX), Math.round(ph * MM_PX), false);
  // Grondplan = doorsnede op 1,2 m: vloer, wanden en staanders, zonder het dak erboven.
  rend.localClippingEnabled = true; rend.clippingPlanes = zicht === 'boven' && snede != null ? [new T.Plane(new T.Vector3(0, -1, 0), snede)] : [];
  rend.render(scene, cam); rend.clippingPlanes = [];
  const beeld = rend.domElement.toDataURL('image/png');
  // wereld (three) → mm binnen het beeld (0,0 = linksboven)
  const naar = (v) => [(v.clone().sub(mid).dot(rechts) * schaal) + pw / 2, ph / 2 - (v.clone().sub(mid).dot(op) * schaal)];
  return { beeld, pw, ph, schaal, rechts, op, mid, naar };
}

// Maatlijn van a naar b (mm op het blad), tekst in het midden; vert = staand.
function maatlijn(doc, a, b, tekst, vert = false) {
  doc.setDrawColor(40, 48, 60); doc.setLineWidth(0.18); doc.line(a[0], a[1], b[0], b[1]);
  const t = 1.4; if (vert) { doc.line(a[0] - t, a[1] + t, a[0] + t, a[1] - t); doc.line(b[0] - t, b[1] + t, b[0] + t, b[1] - t); } else { doc.line(a[0] - t, a[1] + t, a[0] + t, a[1] - t); doc.line(b[0] - t, b[1] + t, b[0] + t, b[1] - t); }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]); doc.setFont('helvetica', 'normal'); doc.setTextColor(20, 26, 40);
  const fs = Math.max(5, Math.min(8, len / Math.max(3, tekst.length) * 2.2)); doc.setFontSize(fs);
  if (doc.getTextWidth(tekst) > len - 1 && len < 6) return; // past niet
  if (vert) doc.text(tekst, a[0] - 1.6, (a[1] + b[1]) / 2, { angle: 90, align: 'center' }); else doc.text(tekst, (a[0] + b[0]) / 2, a[1] - 1.2, { align: 'center' });
}
// Keten van maten langs een rand: posities in meter (oplopend), naar = meter → mm op de as.
function keten(doc, pos, naar, vast, vert, eenheid, totaal = true) {
  if (pos.length < 2) return;
  // Staan de maten te dicht op elkaar (lange constructie op kleine schaal), dan enkel de totale maat: een ketting
  // van onleesbare cijfers zegt niets.
  if (pos.length > 2 && pos.some((v, i) => i > 0 && Math.abs(naar(v) - naar(pos[i - 1])) < 5)) pos = [pos[0], pos[pos.length - 1]];
  const P = (v, off) => (vert ? [vast - off, naar(v)] : [naar(v), vast + off]);
  doc.setDrawColor(150, 158, 170); doc.setLineWidth(0.1);
  for (const v of pos) { const a = P(v, 0); const b = P(v, totaal ? 10 : 5); doc.line(a[0], a[1], b[0], b[1]); }
  if (pos.length > 2) for (let i = 0; i < pos.length - 1; i++) maatlijn(doc, P(pos[i], 4), P(pos[i + 1], 4), fmt(pos[i + 1] - pos[i], eenheid), vert);
  if (totaal) maatlijn(doc, P(pos[0], pos.length > 2 ? 9 : 4), P(pos[pos.length - 1], pos.length > 2 ? 9 : 4), fmt(pos[pos.length - 1] - pos[0], eenheid), vert);
}

// Eén zicht met maatlijnen in een vak (x, y, w, h in mm).
function zichtMetMaten(doc, T, rend, scene, groep, zicht, vak, { eenheid, hoogtes, titel, snede = null }) {
  const marge = 16; const o = ortho(T, rend, scene, groep, zicht, vak.w - marge - 4, vak.h - marge - 10, snede);
  const x0 = vak.x + marge + (vak.w - marge - 4 - o.pw) / 2; const y0 = vak.y + 8 + (vak.h - marge - 10 - o.ph) / 2;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(14, 26, 51); doc.text(titel, vak.x, vak.y + 4);
  doc.addImage(o.beeld, 'PNG', x0, y0, o.pw, o.ph, undefined, 'FAST');
  if (zicht === 'boven' && snede != null) {
    // Gesneden wanden als dikke lijnen, in hun eigen kleur (lichte, transparante wanden donkerder).
    for (const l of snedeLijnen(T, groep, snede)) {
      const p = o.naar(new T.Vector3(l.a[0], snede, l.a[1])); const q = o.naar(new T.Vector3(l.b[0], snede, l.b[1]));
      const k = l.kl.slice(1); let [r, g, bl] = [0, 2, 4].map((i) => parseInt(k.slice(i, i + 2), 16)); const lum = 0.3 * r + 0.59 * g + 0.11 * bl;
      if (lum > 170) { r = Math.round(r * 0.45); g = Math.round(g * 0.45); bl = Math.round(bl * 0.45); }
      doc.setDrawColor(r, g, bl); doc.setLineWidth(l.op < 0.6 ? 0.35 : 0.7); doc.line(x0 + p[0], y0 + p[1], x0 + q[0], y0 + q[1]);
    }
  }
  const st = staanders(T, groep);
  const as = (v3, a) => v3.clone().sub(o.mid).dot(a);
  const hPos = uniek(st.map((s) => as(new T.Vector3(s.x, 0, s.z), o.rechts)));
  // horizontale maten onder het beeld (meter langs 'rechts' → mm)
  const naarH = (v) => x0 + o.pw / 2 + v * o.schaal;
  if (hPos.length >= 2) keten(doc, hPos, naarH, y0 + o.ph + 1, false, eenheid);
  if (zicht === 'boven') {
    const vPos = uniek(st.map((s) => as(new T.Vector3(s.x, 0, s.z), o.op)));
    const naarV = (v) => y0 + o.ph / 2 - v * o.schaal;
    if (vPos.length >= 2) keten(doc, vPos, naarV, x0 - 1, true, eenheid);
  } else {
    // hoogtes links: grond, de opgegeven hoogtes en de top
    const box = new T.Box3().setFromObject(groep); const grondV = as(new T.Vector3(0, 0, 0), o.op);
    const zs = uniek([0, ...(hoogtes || []), box.max.y].filter((z) => z >= 0 && z <= box.max.y + 0.001), 0.05);
    const naarV = (z) => y0 + o.ph / 2 - (grondV + z) * o.schaal;
    if (zs.length > 3 && zs.some((z, i) => i > 0 && Math.abs(naarV(z) - naarV(zs[i - 1])) < 5)) { const dek = Math.max(...(hoogtes || [0]).filter((z) => z <= box.max.y + 0.001), 0); zs.splice(0, zs.length, ...uniek([0, dek, box.max.y], 0.05)); }
    if (zs.length >= 2) {
      doc.setDrawColor(150, 158, 170); doc.setLineWidth(0.1);
      for (const z of zs) doc.line(x0 - 1, naarV(z), x0 - 11, naarV(z));
      for (let i = 0; i < zs.length - 1; i++) maatlijn(doc, [x0 - 5, naarV(zs[i])], [x0 - 5, naarV(zs[i + 1])], fmt(zs[i + 1] - zs[i], eenheid), true);
      if (zs.length > 2) maatlijn(doc, [x0 - 10, naarV(zs[0])], [x0 - 10, naarV(zs[zs.length - 1])], fmt(zs[zs.length - 1], eenheid), true);
    }
  }
  return o;
}

// soort: 'tent' | 'stelling'. maakGroep(T) → Promise<THREE.Group>. kenmerken: [[label, waarde]] voor het titelblok.
export async function bouwerPdf({ titel, sub = '', soort = 'tent', maakGroep, hoogtes = [], kenmerken = [], eenheid = soort === 'stelling' ? 'mm' : 'm', namen = {}, snede = null, bestand, doc: verder = null, bewaar = true }) {
  const T = await import('three');
  const rend = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend.setPixelRatio(1); rend.outputColorSpace = T.SRGBColorSpace; rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap;
  try {
    const groep = await maakGroep(T);
    // Altijd de langste zijde horizontaal: de constructie zo draaien dat haar kleinste omhullende rechthoek (van boven)
    // recht staat en de lange kant langs x loopt. Zo staat een schuin geplaatste truss recht op het grondplan.
    rechtZetten(T, groep);
    // 3D: met grond en schaduw.
    const w3 = wereld(T); for (const o of w3.scene.children.filter((x) => x.name === 'raster')) w3.scene.remove(o); /* geen raster op papier */ if (soort !== 'stelling') { const { sfeer } = await import('./TentDrieGL'); await sfeer(T, rend, w3); } w3.scene.add(groep); const { c, r } = omkader(T, w3, groep); if (soort !== 'stelling') { const { zonLaag } = await import('./TentDrieGL'); zonLaag(w3, c, r); }
    const cam = new T.PerspectiveCamera(32, 1.5, 0.1, 2000); standpunt(cam, c, r, 32, 24, 0.66);
    rend.setSize(1800, 1200, false); rend.render(w3.scene, cam); const drie = rend.domElement.toDataURL('image/jpeg', 0.9);
    // Zichten: witte achtergrond, zacht licht, zonder grond.
    w3.scene.remove(w3.grond); w3.scene.background = new T.Color('#ffffff'); rend.shadowMap.enabled = false; rend.toneMapping = T.NoToneMapping;
    // verder = een document waar deze bladen achteraan bij komen (alle plannen in één PDF); bewaar = false geeft het document terug.
    const doc = verder || new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true }); if (verder) doc.addPage('a3', 'landscape');
    const W = 420; const H = 297; const M = 12;
    const kop = (blad) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(14, 26, 51); doc.text(titel, M, M + 6);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(74, 90, 117); doc.text(sub, M, M + 12);
      doc.text(`Blad ${blad}/2`, W - M, M + 6, { align: 'right' });
      doc.setDrawColor(227, 232, 239); doc.setLineWidth(0.3); doc.line(M, M + 16, W - M, M + 16);
      doc.setFontSize(7.5); doc.setTextColor(132, 146, 168);
      doc.text(`Indicatieve maattekening · maten in ${eenheid === 'mm' ? 'mm' : 'm'} · de plannen van de ${soort === 'stelling' ? 'stellingbouwer' : soort === 'truss' ? 'trussleverancier' : soort === 'container' ? 'unitleverancier' : 'tentbouwer'} zijn bindend · ${new Date().toLocaleDateString('nl-BE')}`, M, H - 7);
      doc.text('Toolen Maps', W - M, H - 7, { align: 'right' });
    };
    // Lange stelling (een brug): eigen indeling zoals het plan van een stellingbouwer. Blad 1 grondplan en zijaanzicht
    // over de volle breedte, blad 2 twee grote 3D-beelden, blad 3 de andere zijde en de kopse kanten.
    const maat0 = new T.Box3().setFromObject(groep).getSize(new T.Vector3());
    if (soort === 'stelling' && Math.max(maat0.x, maat0.z) > 3 * Math.min(maat0.x, maat0.z)) {
      const langX = maat0.x >= maat0.z; const [lang1, lang2, kop1, kop2] = langX ? ['voor', 'achter', 'links', 'rechts'] : ['links', 'rechts', 'voor', 'achter'];
      const naam = (z) => namen[z] || { voor: 'Vooraanzicht', achter: 'Achteraanzicht', links: 'Linkerzijde', rechts: 'Rechterzijde' }[z];
      const kopN = (blad) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(14, 26, 51); doc.text(titel, M, M + 6); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(74, 90, 117); doc.text([sub, ...kenmerken.map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('  ·  '), M, M + 12); doc.text(`Blad ${blad}/3`, W - M, M + 6, { align: 'right' }); doc.setDrawColor(227, 232, 239); doc.setLineWidth(0.3); doc.line(M, M + 16, W - M, M + 16); doc.setFontSize(7.5); doc.setTextColor(132, 146, 168); doc.text(`Indicatieve maattekening · maten in ${eenheid === 'mm' ? 'mm' : 'm'} · de plannen van de stellingbouwer zijn bindend · ${new Date().toLocaleDateString('nl-BE')}`, M, H - 7); doc.text('Toolen Maps', W - M, H - 7, { align: 'right' }); };
      const top = M + 22; const vol = W - 2 * M; const hoog = H - top - 16;
      // 3D: wit, zonder grondvlak, de hele constructie beeldvullend, van beide kanten.
      const bw = vol; const bh = (hoog - 8) / 2; const px = 3000; const py = Math.round((px * bh) / bw);
      const cam3 = new T.PerspectiveCamera(24, bw / bh, 0.1, 4000); rend.setSize(px, py, false);
      const drieën = [[langX ? 24 : 114, 20], [langX ? 204 : 294, 20]].map(([hk, kt]) => { passend(T, cam3, groep, hk, kt); rend.render(w3.scene, cam3); return rend.domElement.toDataURL('image/jpeg', 0.92); });
      rend.shadowMap.enabled = false; rend.toneMapping = T.NoToneMapping;
      kopN(1);
      const h1 = hoog * 0.42;
      zichtMetMaten(doc, T, rend, w3.scene, groep, 'boven', { x: M, y: top, w: vol, h: h1 }, { eenheid, titel: 'Grondplan', snede });
      zichtMetMaten(doc, T, rend, w3.scene, groep, lang1, { x: M, y: top + h1 + 6, w: vol, h: hoog - h1 - 6 }, { eenheid, hoogtes, titel: naam(lang1) });
      doc.addPage('a3', 'landscape'); kopN(2);
      drieën.forEach((b, i) => { const y = top + i * (bh + 8); doc.addImage(b, 'JPEG', M, y, bw, bh, undefined, 'FAST'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(14, 26, 51); doc.text(i === 0 ? '3D, voorzijde' : '3D, achterzijde', M, y + 4); });
      doc.addPage('a3', 'landscape'); kopN(3);
      zichtMetMaten(doc, T, rend, w3.scene, groep, lang2, { x: M, y: top, w: vol, h: hoog * 0.5 }, { eenheid, hoogtes, titel: naam(lang2) });
      const cw2 = (vol - 10) / 2; const y3 = top + hoog * 0.5 + 6;
      zichtMetMaten(doc, T, rend, w3.scene, groep, kop1, { x: M, y: y3, w: cw2, h: hoog * 0.5 - 6 }, { eenheid, hoogtes, titel: naam(kop1) });
      zichtMetMaten(doc, T, rend, w3.scene, groep, kop2, { x: M + cw2 + 10, y: y3, w: cw2, h: hoog * 0.5 - 6 }, { eenheid, hoogtes, titel: naam(kop2) });
      w3.scene.traverse((o) => { o.geometry?.dispose?.(); });
      if (bewaar) doc.save(bestand || `${titel.replace(/[^\w\- ]+/g, '').trim() || 'bouwer'}.pdf`);
      return doc;
    }
    // Blad 1: 3D links, grondplan rechts, kenmerken onder de 3D.
    kop(1);
    const top = M + 22; const hoog = H - top - 18; const links = 200;
    doc.addImage(drie, 'JPEG', M, top, links, (links * 2) / 3, undefined, 'FAST');
    let ky = top + (links * 2) / 3 + 8;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(14, 26, 51); doc.text('Kenmerken', M, ky); ky += 5;
    doc.setFontSize(8.5);
    kenmerken.forEach(([k, v], i) => { const kx = M + (i % 2) * (links / 2); const yy = ky + Math.floor(i / 2) * 5; doc.setFont('helvetica', 'normal'); doc.setTextColor(74, 90, 117); doc.text(String(k), kx, yy); doc.setFont('helvetica', 'bold'); doc.setTextColor(14, 26, 51); doc.text(String(v), kx + 40, yy); });
    zichtMetMaten(doc, T, rend, w3.scene, groep, 'boven', { x: M + links + 10, y: top, w: W - 2 * M - links - 10, h: hoog }, { eenheid, titel: snede != null ? `Grondplan (doorsnede op ${fmt(snede, 'm')} m)` : 'Grondplan', snede });
    // Blad 2: vier aanzichten.
    doc.addPage('a3', 'landscape'); kop(2);
    const cw = (W - 2 * M - 10) / 2; const ch = (H - top - 18 - 8) / 2;
    const vakken = [['voor', 0, 0], ['achter', 1, 0], ['links', 0, 1], ['rechts', 1, 1]];
    for (const [z, i, j] of vakken) zichtMetMaten(doc, T, rend, w3.scene, groep, z, { x: M + i * (cw + 10), y: top + j * (ch + 8), w: cw, h: ch }, { eenheid, hoogtes, titel: namen[z] || { voor: 'Vooraanzicht', achter: 'Achteraanzicht', links: 'Linkerzijde', rechts: 'Rechterzijde' }[z] });
    w3.scene.traverse((o) => { o.geometry?.dispose?.(); });
    if (bewaar) doc.save(bestand || `${titel.replace(/[^\w\- ]+/g, '').trim() || 'bouwer'}.pdf`);
    return doc;
  } finally { rend.dispose(); }
}
