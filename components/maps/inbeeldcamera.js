// Werkplek In beeld, stap 4: wat ziet elke camera. De camera's komen uit de TV-werkplek (een camera op het dek
// van een gebouwde stelling, een camerastelling uit de bibliotheek of een losse camera). Per camera een kijkveld
// van bovenaf dat stopt op wat hoog genoeg is, en de meters doek per partner die in beeld zijn.
//   velden.tvcamera = { lens, opstelling, richting?, hoek?, bereik? }   richting in graden vanaf het noorden, met de klok mee
// Alles in meter (oost, noord) rond de camera zelf.
import { ondergrondVan, opWeg } from './hoogte';
import { isVoertuig, rijStukken, lijnStukken, isParkeerlijn } from './parkeren';
import { plaatser } from './tekening';
import { cameraPlek, stellingAnker, delenVan, stellingMaten, stellingAfgeleid, hoogteOp, grondHoek, uitSleutel, RAND, HOEKEN, RICHTING, leuningHoogte, PLATEN, isStellingBouw } from './stellingbouw';

export const LENS_HOOGTE = 1.45; // lens boven het dek of de grond (statief); handheld op de schouder 1,6 m
const DOEL = 0.5; // hoogte waarop je een doek wil zien (midden van een doek op een nadar)
// Per lens: de beeldhoek waarmee het kijkveld standaard getekend wordt en hoe ver de camera zinvol kijkt.
// Horizontale beeldhoek (16:9, 2/3"-camera) in de groothoek- en telestand, uit de fabrieksgegevens; zoom = verhouding.
// hoek = groothoek: wat de camera kan tonen (kijkveld en "in beeld"); het camerabeeld zoomt van hoek tot tele.
// bereik = tot waar een doek nog leesbaar in beeld komt: een eigen schatting, geen fabrieksgegeven.
//  14x  Canon HJ14ex4.3B / CJ14ex4.3B (4,3–60 mm): 96,3° tot 9,1°
//  22x  Canon HJ22ex7.6B (7,6–168 mm): 64,5° tot 3,3° (berekend uit de brandpuntsafstand)
//  24x  Canon HJ24ex7.5B / CJ24ex7.5B (7,5–180 mm): 65,2° tot 3,1°
//  86x  Canon UJ86x9.3B / XJ86x9.3B (9,3–800 mm): 54,6° tot 0,69°
//  100x Canon XJ100x9.3B (9,3–930 mm): 54,6° tot 0,59°
//  Marshall CV504 met de 4,0 mm-lens (M12): 78,8° (Marshall; B&H vermeldt 85°), geen zoom
// 7x, Groothoek en Super slow motion: geen vaste lens bekend, eigen schatting.
export const LENS_BEELD = {
  '100x': { hoek: 54.6, tele: 0.59, zoom: 100, bereik: 300 }, '86x': { hoek: 54.6, tele: 0.69, zoom: 86, bereik: 250 },
  '24x': { hoek: 65.2, tele: 3.1, zoom: 24, bereik: 150 }, '22x': { hoek: 64.5, tele: 3.3, zoom: 22, bereik: 150 },
  '14x': { hoek: 96.3, tele: 9.1, zoom: 14, bereik: 80 }, '7x': { hoek: 60, tele: 9.2, zoom: 7, bereik: 50, schatting: true },
  Groothoek: { hoek: 80, tele: 80, zoom: 1, bereik: 40, schatting: true }, 'Super slow motion': { hoek: 54.6, tele: 0.69, zoom: 86, bereik: 200, schatting: true },
  Marshall: { hoek: 78.8, tele: 78.8, zoom: 1, bereik: 30 },
};
// Beeldhoek bij een zoomfactor: de brandpuntsafstand schaalt mee, de hoek volgt de tangens (niet hoek / zoom).
export const hoekBijZoom = (hoek, z) => (2 * Math.atan(Math.tan(((Number(hoek) || 1) * Math.PI) / 360) / Math.max(1, Number(z) || 1)) * 180) / Math.PI;
// Een lens die niet in de lijst staat (bv. 96x): een kastlens (60x en meer) begint op 54,6°, een draagbare lens van
// 20x en meer op 65°, kleiner op 96°; de telestand volgt uit de zoomfactor.
export const lensBeeld = (lens) => {
  if (LENS_BEELD[lens]) return LENS_BEELD[lens];
  const x = Number(/(\d+)\s*x/i.exec(lens || '')?.[1]);
  if (!(x > 1)) return { hoek: 50, tele: 50, zoom: 1, bereik: 80, schatting: true };
  const hoek = x >= 60 ? 54.6 : x >= 20 ? 65.2 : 96.3;
  return { hoek, tele: Math.round(hoekBijZoom(hoek, x) * 100) / 100, zoom: x, bereik: x >= 60 ? 250 : x >= 20 ? 150 : 80, schatting: true };
};
const graden = (r) => (((r * 180) / Math.PI) % 360 + 360) % 360;
const stelsel = (ref) => { const k = Math.cos((ref[1] * Math.PI) / 180) * 111320; const ky = 110574; return { naar: (c) => [(c[0] - ref[0]) * k, (c[1] - ref[1]) * ky], terug: (p) => [ref[0] + p[0] / k, ref[1] + p[1] / ky] }; };

// Staat een losse camera op het dek van een gebouwde stelling of brug? Dan de hoogte van het dek boven de grond op die
// plek (hoogte uit de bouwer min de grond onder dat vak, tussen de hoeken in), anders null.
export function dekOnder(items, pos, zelf = null) {
  let best = null;
  for (const it of items || []) {
    if (it.verborgen || it.id === zelf || !isStellingBouw(it) || it.geometrie?.type !== 'LineString') continue;
    const Si = stelsel(it.geometrie.coordinates[0]); const A = stellingAnker(it.geometrie.coordinates.map(Si.naar)); const k = Si.naar(pos);
    let delen; try { delen = delenVan(it.velden.stelling); } catch { delen = []; }
    for (const dl of delen) {
      const M = stellingMaten(dl.d);
      for (const [s2, v] of Object.entries(dl.d.vakken || {})) {
        if (v.soort === 'toren') continue;
        const [i, j] = uitSleutel(s2);
        const h = HOEKEN.map(([u, w]) => { const q = A.naarWereld(dl.T([M.x(i + u), M.y(j + w)])); return [q[0], q[1], (Number(hoogteOp(v, u, w)) || 0) - (Number(grondHoek(v, u, w)) || 0)]; });
        // Twee driehoeken; in de driehoek waar het punt ligt de hoogte tussen de hoeken in.
        for (const [a, b, c] of [[h[0], h[1], h[2]], [h[0], h[2], h[3]]]) {
          const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue;
          const l1 = ((b[1] - c[1]) * (k[0] - c[0]) + (c[0] - b[0]) * (k[1] - c[1])) / d; const l2 = ((c[1] - a[1]) * (k[0] - c[0]) + (a[0] - c[0]) * (k[1] - c[1])) / d; const l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const dek = l1 * a[2] + l2 * b[2] + l3 * c[2];
          if (dek > 0.05 && (!best || dek > best.dek)) best = { dek: Math.round(dek * 100) / 100, id: it.id, naam: it.naam || 'Stelling' };
        }
      }
    }
  }
  return best;
}

// De camera's van het plan, met hun plek (lng, lat), hoogte van de lens en kijkrichting.
export function camerasVan(items, elementenMap) {
  const uit = [];
  for (const it of items || []) {
    if (it.verborgen || !it.geometrie) continue;
    const el = it.element_id ? elementenMap?.get(it.element_id) : null;
    const tv = { ...(el?.eigenschappen?.tvcamera || {}), ...(it.velden?.tvcamera || {}) };
    const g = it.geometrie; let pos = null; let richting = null; let dek = 0; let soort = null; let opStelling = null;
    if (it.velden?.stelling?.camera && g.type === 'LineString' && g.coordinates.length >= 2) {
      let cp = null; try { cp = cameraPlek(it.velden.stelling); } catch { cp = null; }
      if (!cp) continue;
      const S = stelsel(g.coordinates[0]); const A = stellingAnker(g.coordinates.map(S.naar));
      pos = S.terug(A.naarWereld(cp.W));
      const d = [cp.dW[0] * Math.cos(A.a0) - cp.dW[1] * Math.sin(A.a0), cp.dW[0] * Math.sin(A.a0) + cp.dW[1] * Math.cos(A.a0)];
      richting = graden(Math.atan2(d[0], d[1])); dek = Number(cp.h) || 0; soort = 'stelling';
    } else if (el?.eigenschappen?.tvcamera || it.velden?.tvcamera || (el && ((el.eigenschappen?.tags || []).includes('camerastelling') || /camerastelling/i.test(el.naam || '')))) {
      pos = g.type === 'Point' ? g.coordinates : g.type === 'Polygon' ? g.coordinates[0].slice(0, -1).reduce((t, c, _, a) => [t[0] + c[0] / a.length, t[1] + c[1] / a.length], [0, 0]) : g.coordinates[0];
      richting = graden(((Number(it.parameters?.rot) || 0) * Math.PI) / 180);
      dek = Number(el?.hoogte_m) || Number(/h\s*(\d+[,.]?\d*)/i.exec(el?.naam || '')?.[1]?.replace(',', '.')) || 0;
      soort = el?.eigenschappen?.tvcamera && !((el.eigenschappen?.tags || []).includes('camerastelling')) ? 'los' : 'stelling';
      if (soort === 'los') dek = 0;
      // Een losse camera of een statief op een brug: op het dek van die brug.
      if (!dek) { const op = dekOnder(items, pos, it.id); if (op) { dek = op.dek; opStelling = op.naam; } }
    } else continue;
    const std = lensBeeld(tv.lens);
    const lensH = dek + (tv.opstelling === 'los' ? 1.6 : LENS_HOOGTE);
    uit.push({
      id: it.id, naam: it.naam || el?.naam || 'Camera', lens: tv.lens || '', opstelling: tv.opstelling || (soort === 'los' ? 'los' : 'statief'), soort, dek, opStelling, h: lensH, pos,
      richting: Number.isFinite(Number(tv.richting)) && tv.richting !== '' && tv.richting != null ? graden((Number(tv.richting) * Math.PI) / 180) : richting, richtingEigen: tv.richting != null && tv.richting !== '',
      hoek: Number(tv.hoek) > 0 ? Math.min(170, Number(tv.hoek)) : std.hoek, bereik: Number(tv.bereik) > 0 ? Number(tv.bereik) : std.bereik,
    });
  }
  return uit.sort((a, b) => String(a.naam).localeCompare(String(b.naam), 'nl', { numeric: true }));
}

// Snijpunt van de straal o + t·d (t > 0) met het lijnstuk a–b: de afstand t, of null.
function straalOp(o, d, a, b) {
  const ex = b[0] - a[0]; const ey = b[1] - a[1]; const den = d[0] * ey - d[1] * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den; const u = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den;
  return t > 0.05 && u >= 0 && u <= 1 ? t : null;
}
// De schaduw achter een obstakel op afstand t met hoogte H, voor een lens op hoogte hc die naar DOEL kijkt:
// van t tot waar de zichtlijn weer over de bovenkant gaat (oneindig als het obstakel hoger is dan de lens).
const schaduwTot = (t, H, hc) => (H >= hc - 0.05 ? Infinity : H <= DOEL ? t : (t * (hc - DOEL)) / (hc - H));

// Wat elke camera ziet. r = het resultaat van parcoursRollen (afsluitingen met monsters, doekStukken, partners).
// grond = { op(lngLat) → meter } uit hoogte.js (of null = vlakke grond): dan telt het terrein mee. Een heuvel
// tussen de lens en het doek neemt het zicht weg, en een hek op een helling staat hoger of lager dan de camera.
// top = hetzelfde voor het oppervlak met bomen en gebouwen (DSM): wat meer dan 2,5 m boven de grond uitsteekt,
// neemt ook het zicht weg.
export function cameraBeeld({ r, items, elementenMap, stralen = 48, grond = null, top = null }) {
  const cams = camerasVan(items, elementenMap);
  const perPartner = {}; const gezien = new Set();
  const el = (it) => (it.element_id ? elementenMap?.get(it.element_id) : null);
  const plat = (it, e) => (it?.velden?.vloer != null ? !!it.velden.vloer : !!(e?.eigenschappen?.vloer ?? e?.eigenschappen?.module));
  const hoog = (it, e) => Number(it?.velden?.hoogte) || Number(e?.hoogte_m) || 0;
  const camIds = new Set(cams.map((c) => c.id));
  const objecten = (items || []).filter((it) => !it.verborgen && it.geometrie?.type === 'Polygon' && it.element_id && !camIds.has(it.id) && !plat(it, el(it)) && hoog(it, el(it)) >= 1).map((it) => ({ ring: it.geometrie.coordinates[0], H: hoog(it, el(it)) }));
  for (const cam of cams) {
    const S = stelsel(cam.pos); const R = cam.bereik;
    // Hoogte van de grond tegenover de voet van de camera (0 zonder hoogtemodel of buiten het raster).
    const g0 = grond ? grond.op(cam.pos) : null; cam.grond = g0;
    const G = g0 == null ? () => 0 : (q) => { const v = grond.op(S.terug(q)); return v == null ? 0 : v - g0; };
    // Het oppervlak: de grond, of de kruin of het dak waar die meer dan 2,5 m hoger ligt (niet vlak bij de camera zelf).
    const O = g0 == null || !top ? G : (q) => { const g = G(q); if (Math.hypot(q[0], q[1]) < 10) return g; const v = top.op(S.terug(q)); return v != null && v - g0 - g > 2.5 ? v - g0 : g; };
    // Is een doel op afstand D in richting d, op hoogte Zt, te zien? Niet als een obstakel of het terrein boven de zichtlijn komt.
    const dicht = (d, D, Zt, eigen = null) => {
      const lijn = (t) => cam.h + ((Zt - cam.h) * t) / D;
      for (const s of seg) { if (eigen && s.id === eigen) continue; const t = straalOp([0, 0], d, s.a, s.b); if (t == null || t >= D - 0.3) continue; if ((g0 == null ? 0 : G([d[0] * t, d[1] * t])) + s.H > lijn(t) + (s.H >= cam.h - 0.05 && g0 == null ? -1e9 : 0)) return true; }
      if (g0 != null) for (let t = 3; t < D - 3; t += 3) if ((t < D - 6 ? O : G)([d[0] * t, d[1] * t]) > lijn(t) + 0.15) return true;
      return false;
    };
    // Obstakels binnen bereik: randen van hoge objecten en de afsluitingen (hoogte van hun drager).
    const seg = [];
    for (const o of objecten) { const p = o.ring.map(S.naar); if (!p.some((q) => Math.abs(q[0]) <= R && Math.abs(q[1]) <= R)) continue; for (let i = 1; i < p.length; i++) seg.push({ a: p[i - 1], b: p[i], H: o.H, id: null }); }
    for (const a of r?.afsluitingen || []) {
      if (a.brug) continue; // een leuning op een brugdek is geen obstakel op de grond
      const p = a.monsters.map((x) => S.naar(x.c)); const H = Number(a.regel?.hoogte) || 1.1;
      for (let i = 1; i < p.length; i++) { if (Math.abs(p[i][0]) > R + 5 || Math.abs(p[i][1]) > R + 5) continue; if (Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) > 6) continue; seg.push({ a: p[i - 1], b: p[i], H, id: a.id }); }
    }
    const rad = (g) => (g * Math.PI) / 180;
    // Kijkveld: per straal tot het eerste obstakel dat hoger is dan de lens of een schaduw van 20 m of meer werpt,
    // anders tot het bereik. De korte schaduw achter een nadar telt wel mee voor de doeken, niet voor het veld.
    const ring = [cam.pos];
    for (let k = 0; k <= stralen; k++) {
      const a = rad(cam.richting - cam.hoek / 2 + (cam.hoek * k) / stralen); const d = [Math.sin(a), Math.cos(a)]; let eind = R;
      for (const s of seg) {
        const t = straalOp([0, 0], d, s.a, s.b); if (t == null || t >= eind) continue;
        if (g0 == null) { if (schaduwTot(t, s.H, cam.h) - t >= 20) eind = t; continue; }
        // Met terrein: is de grond 20 m achter het obstakel nog te zien over de bovenkant?
        const D = t + 20; const Zt = G([d[0] * D, d[1] * D]) + DOEL; if (G([d[0] * t, d[1] * t]) + s.H > cam.h + ((Zt - cam.h) * t) / D) eind = t;
      }
      // Het terrein zelf: het veld stopt waar de grond 20 m aan een stuk achter een helling verdwijnt.
      if (g0 != null) {
        let horizon = -Infinity; let weg = 0; let sinds = 0;
        for (let t = 3; t <= eind; t += 3) {
          const z = G([d[0] * t, d[1] * t]); const zicht = (z + DOEL - cam.h) / t;
          if (zicht < horizon - 1e-6) { if (!weg) sinds = t; weg += 3; if (weg >= 20) { eind = sinds; break; } } else weg = 0;
          horizon = Math.max(horizon, (O([d[0] * t, d[1] * t]) - cam.h) / t);
        }
      }
      ring.push(S.terug([d[0] * eind, d[1] * eind]));
    }
    ring.push(cam.pos); cam.veld = { type: 'Polygon', coordinates: [ring] };
    // Doeken in beeld: binnen hoek en bereik, de camera staat aan de kant waar het doek naar kijkt, en geen schaduw.
    cam.inBeeld = {}; cam.totaal = 0; const dr = [Math.sin(rad(cam.richting)), Math.cos(rad(cam.richting))];
    for (let i = 0; i < (r?.doekStukken || []).length; i++) {
      const st = r.doekStukken[i]; const pts = st.c.map(S.naar); const m = [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2];
      const D = Math.hypot(m[0], m[1]); if (D > R || D < 0.5) continue;
      const cos = (m[0] * dr[0] + m[1] * dr[1]) / D; if (cos < Math.cos(rad(cam.hoek / 2))) continue;
      if (st.kijkt && -(m[0] * st.kijkt[0] + m[1] * st.kijkt[1]) <= 0) continue; // de camera staat achter het doek
      if (dicht([m[0] / D, m[1] / D], D, G(m) + DOEL, st.id)) continue;
      const len = st.len || 5; cam.inBeeld[st.p] = (cam.inBeeld[st.p] || 0) + len; cam.totaal += len;
      if (!gezien.has(i)) { gezien.add(i); perPartner[st.p] = (perPartner[st.p] || 0) + len; }
    }
  }
  return { cams, perPartner, totaal: Object.values(perPartner).reduce((t, x) => t + x, 0) };
}

// Kaartlaag: de kijkvelden en een naam bij elke camera.
export function cameraGeojson(res, gekozenId = null) {
  const f = [];
  for (const c of res?.cams || []) {
    f.push({ type: 'Feature', geometry: c.veld, properties: { soort: 'veld', gekozen: c.id === gekozenId ? 1 : 0 } });
    f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: c.pos }, properties: { soort: 'camera', t: c.naam, gekozen: c.id === gekozenId ? 1 : 0 } });
  }
  return f;
}

// Stap 5: wat er in het camerabeeld getekend wordt, in meter rond de camera (x = oost, y = noord, z = hoogte).
// Alleen wat binnen het bereik ligt (met wat marge), zodat het beeld licht blijft.
export function cameraScene({ cam, r, items, elementenMap, grond = null, top = null, foto = null }) {
  const S = stelsel(cam.pos); const R = cam.bereik + 30; const binnen = (q) => Math.hypot(q[0], q[1]) <= R;
  const el = (it) => (it.element_id ? elementenMap?.get(it.element_id) : null);
  const plat = (it, e) => (it?.velden?.vloer != null ? !!it.velden.vloer : !!(e?.eigenschappen?.vloer ?? e?.eigenschappen?.module));
  const hoog = (it, e) => Number(it?.velden?.hoogte) || Number(e?.hoogte_m) || 0;
  // De grond tegenover de voet van de camera: z(x, y) in meter (0 zonder hoogtemodel), en een raster voor het beeld.
  const g0 = grond ? grond.op(cam.pos) : null;
  const z = g0 == null ? () => 0 : (x, y) => { const v = grond.op(S.terug([x, y])); return v == null ? 0 : v - g0; };
  const scene = { parcours: [], hekken: [], doeken: [], objecten: [], renners: [], publiek: [], h: cam.h, richting: cam.richting, hoek: cam.hoek, z, terrein: null };
  // Afstand van p in richting n tot het eerste hek (Infinity als er binnen max meter geen staat).
  const straal = (p, n, max) => {
    let best = Infinity;
    for (const h of scene.hekken) {
      const sx = h.b[0] - h.a[0]; const sy = h.b[1] - h.a[1]; const d = n[0] * sy - n[1] * sx; if (Math.abs(d) < 1e-9) continue;
      const t = ((h.a[0] - p[0]) * sy - (h.a[1] - p[1]) * sx) / d; const u = ((h.a[0] - p[0]) * n[1] - (h.a[1] - p[1]) * n[0]) / d;
      if (u >= 0 && u <= 1 && t > 0.2 && t < max && t < best) best = t;
    }
    return best;
  };
  if (g0 != null) {
    const stap = R > 200 ? 5 : R > 100 ? 4 : 3; const n = Math.ceil((R * 2) / stap) + 1; const hz = new Float32Array(n * n); let min = Infinity; let max = -Infinity;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = z(-R + i * stap, -R + j * stap); hz[j * n + i] = v; if (v < min) min = v; if (v > max) max = v; }
    // Een keer afvlakken over 3 × 3 punten: het hoogtemodel per meter hobbelt, het beeld wordt anders brokkelig.
    const hz2 = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let t = 0; let c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di; const b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue; t += hz[b * n + a]; c += 1; } hz2[j * n + i] = t / c; }
    hz.set(hz2);
    scene.terrein = { n, stap, R, z: hz, min, max };
    // Bomen en gebouwen uit het oppervlaktemodel: per vakje wat meer dan 2,5 m boven de grond uitsteekt.
    if (top) {
      scene.opstand = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = -R + i * stap; const y = -R + j * stap; if (Math.hypot(x, y) < 10 || Math.hypot(x, y) > R) continue;
        const v = top.op(S.terug([x, y])); if (v == null) continue; const H = v - g0 - hz[j * n + i];
        // Boom of gebouw: groen op de luchtfoto = boom; anders gebouw (in de winter zijn kale bomen grijs: lager dan 9 m ook boom).
        const kl = foto ? foto.kleurOp(S.terug([x, y])) : null; const groen = kl && kl[1] >= kl[0] + 1 && kl[1] > kl[2] + 6;
        if (H > 2.5) scene.opstand.push({ x, y, z: hz[j * n + i], H: Math.min(H, 40), stap, boom: groen || (!kl && H < 15) || (H < 9 && !groen && kl && Math.max(...kl) - Math.min(...kl) > 10) });
      }
    }
  }
  const partner = new Map((r?.partners || []).map((x) => [x.id, x]));
  // De hekken op de echte lijn van het item, knikpunt voor knikpunt, in stukken van hoogstens 2,5 m (een nadar):
  // zo snijdt een bocht niet af en hangen de doeken er precies voor.
  const perId = new Map((items || []).map((it) => [it.id, it]));
  for (const a of r?.afsluitingen || []) {
    if (a.brug) continue; // de leuning van een brug tekent de stelling zelf
    const it = perId.get(a.id); const H = a.drager === 'heras' ? 2 : a.drager === 'schuin' ? 0.95 : a.drager === 'drape' ? 3 : 1.1;
    const lijn = it?.geometrie?.type === 'LineString' ? it.geometrie.coordinates.map(S.naar) : a.monsters.map((x) => S.naar(x.c));
    for (let i = 1; i < lijn.length; i++) {
      const p0 = lijn[i - 1]; const p1 = lijn[i]; const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (!(L > 0.05)) continue;
      const n = Math.max(1, Math.ceil(L / 2.5));
      for (let k = 0; k < n; k++) {
        const q0 = [p0[0] + ((p1[0] - p0[0]) * k) / n, p0[1] + ((p1[1] - p0[1]) * k) / n]; const q1 = [p0[0] + ((p1[0] - p0[0]) * (k + 1)) / n, p0[1] + ((p1[1] - p0[1]) * (k + 1)) / n];
        if (binnen(q0) || binnen(q1)) scene.hekken.push({ a: q0, b: q1, H, drager: a.drager });
      }
    }
  }
  // Het parcours als lint tussen de twee dichtste hekkenlijnen: om de 1,5 m een dwarslijn naar links en rechts tot het
  // eerste hek (hoogstens 12 m). Waar er geen hek staat, de breedte van de buren (of de afstand uit de monsters, 2,5 m).
  if (r?.lijn) {
    const rand = new Map();
    for (const a of r.afsluitingen || []) for (const x of a.monsters) { const k = `${a.kant}:${Math.floor(x.m / 5)}`; if (!rand.has(k) || x.d < rand.get(k)) rand.set(k, x.d); }
    const half = (kant, m) => { const d = rand.get(`${kant}:${Math.floor(m / 5)}`); return d == null ? 2.5 : Math.max(1.2, Math.min(8, d - 0.15)); };
    const ruwe = r.lijn.coordinates.map(S.naar); const dicht = []; let m = 0;
    for (let i = 0; i < ruwe.length; i++) {
      if (i) { const a = ruwe[i - 1]; const b = ruwe[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(L / 1.5)); for (let k = 1; k <= n; k++) dicht.push({ q: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], m: m + (L * k) / n }); m += L; } else dicht.push({ q: ruwe[0], m: 0 });
    }
    let stuk = [];
    const sluit = () => {
      if (stuk.length > 1) {
        const bl = []; const br = [];
        for (let i = 0; i < stuk.length; i++) {
          const a = stuk[Math.max(0, i - 1)].q; const c = stuk[Math.min(stuk.length - 1, i + 1)].q; const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; const n = [-(c[1] - a[1]) / L, (c[0] - a[0]) / L];
          bl.push(straal(stuk[i].q, n, 12)); br.push(straal(stuk[i].q, [-n[0], -n[1]], 12));
        }
        const glad = (w, kant) => w.map((_, i) => { const raam = w.slice(Math.max(0, i - 2), i + 3).filter((v) => v < Infinity).sort((x, y) => x - y); const w0 = raam.length ? raam[Math.floor(raam.length / 2)] - 0.1 : null; return w0 != null && w0 <= 5 ? Math.max(1, w0) : Math.min(half(kant, stuk[i].m), w0 != null ? 5 : 3); });
        const gl = glad(bl, 'links'); const gr = glad(br, 'rechts');
        // De breedte nog eens uitmiddelen over 3 punten, zodat de rand niet springt.
        const zacht = (w) => w.map((_, i) => (w[Math.max(0, i - 1)] + w[i] + w[Math.min(w.length - 1, i + 1)]) / 3);
        const zl2 = zacht(gl); const zr2 = zacht(gr);
        // Ondergrond uit de luchtfoto (gras, zand, asfalt, grond), de meest voorkomende over 9 punten (± 13 m).
        const ruwS = stuk.map((x) => { if (!foto) return null; const c = S.terug(x.q); return ondergrondVan(foto.kleurOp(c), opWeg(foto.wegen, c)); });
        const soort = ruwS.map((_, i) => { const tel = {}; for (let k = Math.max(0, i - 4); k <= Math.min(ruwS.length - 1, i + 4); k++) if (ruwS[k]) tel[ruwS[k]] = (tel[ruwS[k]] || 0) + 1; let best = null; for (const [k, n] of Object.entries(tel)) if (!best || n > tel[best]) best = k; return best || 'gras'; });
        scene.parcours.push(stuk.map((x, i) => [x.q[0], x.q[1], zl2[i], zr2[i], soort[i]]));
      }
      stuk = [];
    };
    for (const x of dicht) { if (binnen(x.q)) stuk.push(x); else sluit(); }
    sluit();
  }
  for (const d of r?.doekStukken || []) {
    // Het doek hangt tegen het hek (6 cm ervoor) en volgt de lijn punt voor punt.
    // In een bocht schuift elk punt loodrecht op de lijn daar (verstek), niet allemaal in één richting.
    const k = d.kijkt || [0, 0]; const ruw = (d.lijn || d.c).map(S.naar); if (!binnen(ruw[0]) && !binnen(ruw[ruw.length - 1])) continue;
    const pts = naastLijn(ruw, k, 0.05);
    const a = r.afsluitingen.find((x) => x.id === d.id); const top = Math.max(0.5, Math.min((a?.regel?.hoogte || 1.1), a?.drager === 'heras' ? 2 : 3) - 0.08);
    scene.doeken.push({ zk: d.zk || 0, brug: a?.brug || null, hs: d.hs || null, a: pts[0], b: pts[pts.length - 1], pts, z0: a?.brug ? 0.1 : 0.12, z1: a?.brug ? 1.05 : top, kleur: d.kleur, naam: partner.get(d.p)?.naam || '', beeld: partner.get(d.p)?.beeld || null, kijkt: k });
  }
  // Wagens (voertuigen en showwagens van een partner) en LED-balkjes: als echte vorm in het beeld, niet als blok.
  scene.wagens = []; scene.leds = [];
  const isWagen = (e) => !!e && (isVoertuig(e) || (e.tekenwijze === 'schaal' && /\b(wagen|auto|suv|leapmotor)\b/i.test(e.naam || '') && !/vrachtwagen|bestelwagen|tapwagen|ziekenwagen|verkoopwagen|showroomwagen|trailer|truck/i.test(e.naam || '')));
  const isLedBalk = (e) => !!e && /led-?balk|led-?boarding|ledboard/i.test(e.naam || '');
  const wagenKleuren = ['#E5E7EB', '#1F2937', '#9CA3AF', '#6B7280', '#1E3A8A', '#7F1D1D', '#F3F4F6', '#374151'];
  const zetWagen = (midden, rot, L, W, H, e, n) => {
    const c = S.naar(midden); if (!binnen(c)) return;
    const f = S.naar(plaatser(midden, rot)([1, 0])); const d = [f[0] - c[0], f[1] - c[1]]; const dl = Math.hypot(d[0], d[1]) || 1;
    const kleur = /leapmotor/i.test(e?.naam || '') ? ['#D9DDE1', '#3A4148', '#8FA3A0'][n % 3] : wagenKleuren[Math.floor(Math.abs(Math.sin(c[0] * 7.1 + c[1] * 3.3)) * wagenKleuren.length)];
    scene.wagens.push({ x: c[0], y: c[1], r: [d[0] / dl, d[1] / dl], L: Math.max(2.5, L), W: Math.max(1.4, W), H: Math.max(1.2, Math.min(2.2, H || 1.6)), kleur });
  };
  for (const it of items || []) {
    if (it.verborgen || it.id === cam.id || !it.element_id) continue;
    const e = el(it);
    if (isWagen(e)) {
      const p = it.parameters || {}; const H = Number(e.hoogte_m) || 1.6;
      if (isParkeerlijn(it) || it.geometrie?.type === 'LineString') { lijnStukken(it, e).forEach((st, n) => zetWagen(st.midden, st.rot, st.L, st.W, H, e, n)); continue; }
      if (it.geometrie?.type !== 'Polygon' || !Array.isArray(p.midden)) continue;
      if ((Number(p.aantal) || 1) > 1) { const T = plaatser(p.midden, Number(p.rot) || 0); rijStukken(p).forEach((st, n) => zetWagen(T([st.x, st.y]), (Number(p.rot) || 0) + (st.rot || 0), st.L, st.W, H, e, n)); }
      else zetWagen(p.midden, Number(p.rot) || 0, Number(p.breedte) || Number(e.breedte_m) || 4.5, Number(p.diepte) || Number(e.diepte_m) || 1.85, H, e, 0);
      continue;
    }
    if (isLedBalk(e) && Array.isArray(it.parameters?.midden)) {
      // SportLED-balkjes (tekening sl-led-balkjes): twee balken van 4 m dwars op het parcours, afstand ertussen uit de
      // schuiver, het scherm aan de -y-kant van de tekening, en de module met generator (1 × 1 m) ernaast.
      const p = it.parameters; const T = plaatser(p.midden, Number(p.rot) || 0); const af = Number(p.afstand) || Number(e.eigenschappen?.schuif_afstand?.standaard) || 4;
      const o0 = S.naar(T([0, 0])); const o1 = S.naar(T([0, -1])); const kijkt = [o1[0] - o0[0], o1[1] - o0[1]]; const kl = Math.hypot(kijkt[0], kijkt[1]) || 1;
      if (!binnen(o0)) continue;
      for (const yb of [af / 2, -af / 2]) scene.leds.push({ a: S.naar(T([-2.7, yb])), b: S.naar(T([1.3, yb])), kijkt: [kijkt[0] / kl, kijkt[1] / kl], H: Number(e.hoogte_m) >= 0.2 ? Number(e.hoogte_m) : 0.4 });
      (scene.ledModules = scene.ledModules || []).push({ ...(() => { const m = S.naar(T([2.2, 0])); return { x: m[0], y: m[1] }; })(), r: [-kijkt[1] / kl, kijkt[0] / kl] });
      continue;
    }
    if (isLedBalk(e) && it.geometrie?.type === 'Polygon') {
      // Het scherm is de lange zijde die naar het parcours kijkt; hoogte van het element (standaard 0,9 m).
      const ring = it.geometrie.coordinates[0].slice(0, -1).map(S.naar); if (ring.length < 4 || !ring.some(binnen)) continue;
      const zij = [0, 1, 2, 3].map((k) => [ring[k], ring[(k + 1) % 4]]).sort((u, v) => Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) - Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1])).slice(0, 2);
      const mid = ring.reduce((t, q) => [t[0] + q[0] / ring.length, t[1] + q[1] / ring.length], [0, 0]);
      const afst = (q) => { let best = Infinity; for (const st of scene.parcours) for (const x of st) best = Math.min(best, Math.hypot(x[0] - q[0], x[1] - q[1])); return best; };
      const [a, b] = zij.sort((u, v) => afst([(u[0][0] + u[1][0]) / 2, (u[0][1] + u[1][1]) / 2]) - afst([(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2]))[0];
      const zm = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const nl = Math.hypot(zm[0] - mid[0], zm[1] - mid[1]) || 1;
      scene.leds.push({ a, b, kijkt: [(zm[0] - mid[0]) / nl, (zm[1] - mid[1]) / nl], H: Number(e.hoogte_m) >= 0.3 ? Number(e.hoogte_m) : 0.9 });
      continue;
    }
    if (it.geometrie?.type !== 'Polygon') continue;
    const H = hoog(it, e); if (plat(it, e) || H < 0.5) continue;
    const ring = it.geometrie.coordinates[0].map(S.naar); if (!ring.some(binnen)) continue;
    scene.objecten.push({ ring, H: Math.min(H, 30), naam: it.naam || e?.naam || '' });
  }
  // Publiek aan de andere kant van de afsluiting, tegen het hek, in één of twee rijen. Niet waar er binnen 8 m achter het hek
  // nog een hek staat (safetyzone, tong of strook tussen twee doorgangen: daar kan geen publiek bij), nooit op het
  // parcours, niet in een tent of container, niet waar het publiek op de lijn uit staat. Vast patroon uit de plek.
  // Ligt q op het lint van het parcours (met 0,5 m marge)? Per stuk het dichtste lijnstuk, links of rechts ervan.
  const opParcours = (q) => {
    for (const st of scene.parcours) for (let i = 1; i < st.length; i++) {
      const a = st[i - 1]; const b = st[i]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l2 = dx * dx + dy * dy; if (!(l2 > 0)) continue;
      const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2; if (t < -0.05 || t > 1.05) continue;
      const L = Math.sqrt(l2); const zij = (dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / L; const h = zij > 0 ? a[2] + (b[2] - a[2]) * Math.max(0, Math.min(1, t)) : a[3] + (b[3] - a[3]) * Math.max(0, Math.min(1, t));
      if (Math.abs(zij) < h + 0.5) return true;
    }
    return false;
  };
  // De camera heeft vrije ruimte: niemand binnen 4 m van de lens, en niemand vlak voor de lens (binnen 15 m in de beeldhoek).
  const kijkR = [Math.sin((cam.richting * Math.PI) / 180), Math.cos((cam.richting * Math.PI) / 180)];
  const vrijVoorLens = (q) => { const D = Math.hypot(q[0], q[1]); if (D < 4) return true; if (D > 15) return false; return (q[0] * kijkR[0] + q[1] * kijkR[1]) / D > Math.cos(((cam.hoek / 2 + 8) * Math.PI) / 180); };
  const toeval = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
  const inRing = (q, ring) => { let inn = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1] || 1e-9) + a[0]) inn = !inn; } return inn; };
  // Vlakken Geen publiek (rol op het item), zoals bij de indeling van de zones.
  const verboden = (items || []).filter((x) => !x.verborgen && x.velden?.parcours?.rol === 'geenpubliek' && x.geometrie?.type === 'Polygon').map((x) => x.geometrie.coordinates[0].map(S.naar));
  for (const a of r?.afsluitingen || []) {
    if (a.brug || a.publiekUit || a.drager === 'heras' || scene.publiek.length > 9000) continue;
    for (const x of a.opLijn || []) {
      const c = S.naar(x.c); if (!binnen(c) || !x.naar) continue;
      const weg = [-x.naar[0], -x.naar[1]]; const t = [weg[1], -weg[0]];
      if (straal(c, weg, 8) < 8) continue;
      // Dicht tegen elkaar zoals op de beelden van een cross: om de 0,5 m, drie rijen die naar achter dunner worden.
      for (const [rij, kans] of [[0.42, 0.85], [0.95, 0.55], [1.5, 0.3]]) for (const o of [-1, -0.5, 0, 0.5, 1]) {
        const q = [c[0] + t[0] * o + weg[0] * rij, c[1] + t[1] * o + weg[1] * rij]; const v = toeval(q[0], q[1]);
        if (v > kans || vrijVoorLens(q) || opParcours(q) || scene.wagens.some((w) => Math.hypot(q[0] - w.x, q[1] - w.y) < w.L / 2 + 0.4) || verboden.some((v) => inRing(q, v)) || scene.objecten.some((ob) => inRing(q, ob.ring))) continue; // niet voor de lens
        const j = toeval(q[1], q[0]) - 0.5;
        scene.publiek.push([q[0] + t[0] * j * 0.2, q[1] + t[1] * j * 0.2, 1.6 + toeval(q[0] + 1, q[1]) * 0.28, Math.floor(toeval(q[0], q[1] + 1) * 100), toeval(q[0] + 2, q[1] + 3) < 0.4]);
      }
    }
  }
  // Drie renners op het parcours waar de camera naar kijkt, op ware lengte (1,75 m).
  const dr = [Math.sin((cam.richting * Math.PI) / 180), Math.cos((cam.richting * Math.PI) / 180)]; const kandidaten = [];
  // Niet dichter dan waar een renner nog ruim in het beeld past (een lange lens ziet dichtbij alleen een stuk rug).
  const dichtbij = Math.max(8, 2.2 / Math.tan((verticaleHoek(cam.hoek) * Math.PI) / 360));
  for (const stuk of scene.parcours) for (let i = 1; i < stuk.length; i++) {
    const L = Math.hypot(stuk[i][0] - stuk[i - 1][0], stuk[i][1] - stuk[i - 1][1]); const n = Math.max(1, Math.round(L / 5));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n; const m = [stuk[i - 1][0] + (stuk[i][0] - stuk[i - 1][0]) * t, stuk[i - 1][1] + (stuk[i][1] - stuk[i - 1][1]) * t]; const D = Math.hypot(m[0], m[1]);
      if (D < dichtbij || D > cam.bereik) continue;
      const rl = L || 1; if ((m[0] * dr[0] + m[1] * dr[1]) / D > Math.cos((cam.hoek * Math.PI) / 360)) kandidaten.push({ p: [m[0], m[1], (stuk[i][0] - stuk[i - 1][0]) / rl, (stuk[i][1] - stuk[i - 1][1]) / rl], D });
    }
  }
  kandidaten.sort((x, y) => x.D - y.D);
  for (const k of [0, Math.floor(kandidaten.length / 3), Math.floor((2 * kandidaten.length) / 3)]) if (kandidaten[k] && !scene.renners.some((x) => x === kandidaten[k].p)) scene.renners.push(kandidaten[k].p);
  // Bruggen en andere stellingen, zoals de stellingbouwer ze afleidt (stellingAfgeleid): het dek per vak op zijn hoogte,
  // de staanders waar de bouwer ze zet (niet in een vrije doorgang), de leuningen zoals daar gekozen, de aanloopplaten
  // en het passtuk tussen twee delen. Hoogtes in de bouwer gelden vanaf het nulpeil van de stelling (de laagste grond);
  // dat nulpeil leggen we op het terrein uit het hoogtemodel.
  scene.stellingen = [];
  for (const it of items || []) {
    if (it.verborgen || it.id === cam.id || !isStellingBouw(it) || it.geometrie?.type !== 'LineString') continue;
    const st = it.velden.stelling; const Si = stelsel(it.geometrie.coordinates[0]); const A = stellingAnker(it.geometrie.coordinates.map(Si.naar));
    const naar = (q) => S.naar(Si.terug(A.naarWereld(q)));
    const plaat = (k) => (PLATEN.find((x) => x.k === k) || PLATEN[0]).kleur;
    let delen; try { delen = delenVan(st); } catch { delen = []; }
    // Nulpeil: terrein min de grondhoogte die de bouwer op die hoek kent, de mediaan over alle hoeken.
    const peil = []; let dichtbij = false;
    for (const dl of delen) { const M = stellingMaten(dl.d); for (const [s2, v] of Object.entries(dl.d.vakken || {})) { const [i, j] = uitSleutel(s2); for (const [u, w] of HOEKEN) { const q = naar(dl.T([M.x(i + u), M.y(j + w)])); if (binnen(q)) dichtbij = true; peil.push(z(q[0], q[1]) - (Number(grondHoek(v, u, w)) || 0)); } } }
    if (!dichtbij || !peil.length) continue;
    peil.sort((a, b) => a - b); const z0 = peil[Math.floor(peil.length / 2)];
    const dekken = []; const palen = []; const leuning = [];
    for (const dl of delen) {
      const M = stellingMaten(dl.d); const vakken = dl.d.vakken || {};
      const P = (x, y, h) => { const q = naar(dl.T([x, y])); return [q[0], q[1], z0 + h]; };
      let af = null; try { af = stellingAfgeleid(dl.d, { verbonden: dl.verbonden }); } catch { af = null; }
      for (const [s2, v] of Object.entries(vakken)) {
        if (v.soort === 'toren') continue;
        const [i, j] = uitSleutel(s2);
        dekken.push({ p: HOEKEN.map(([u, w]) => P(M.x(i + u), M.y(j + w), Number(hoogteOp(v, u, w)) || 0)), kleur: plaat(v.plaat || st.plaat) });
      }
      if (!af) continue;
      for (const n of af.knopen || []) { const q = P(M.x(n.i), M.y(n.j), 0); palen.push({ x: q[0], y: q[1], z0: z0 + (Number(n.g) || 0), z1: z0 + (Number(n.h) || 0) }); }
      for (const r of af.randen || []) {
        if (!r.leuning || r.k >= 4) continue;
        const [a, b] = RAND[r.k]; const [ua, wa] = HOEKEN[a]; const [ub, wb] = HOEKEN[b];
        leuning.push({ a: P(M.x(r.i + ua), M.y(r.j + wa), Number(r.ha) || 0), b: P(M.x(r.i + ub), M.y(r.j + wb), Number(r.hb) || 0), H: leuningHoogte(r.lsoort) });
      }
      for (const al of af.aanloop || []) {
        if (al.k >= 4) continue;
        const [a, b] = RAND[al.k]; const [ua, wa] = HOEKEN[a]; const [ub, wb] = HOEKEN[b]; const [dx, dy] = RICHTING[al.k]; const L = Number(al.L) || 0; if (!(L > 0)) continue;
        const xa = M.x(al.i + ua); const ya = M.y(al.j + wa); const xb = M.x(al.i + ub); const yb = M.y(al.j + wb); const zt = Number(al.z) || 0; const zg = Number(al.g) || 0;
        dekken.push({ p: [P(xa, ya, zt), P(xb, yb, zt), P(xb + dx * L, yb + dy * L, zg), P(xa + dx * L, ya + dy * L, zg)], kleur: plaat(st.plaat) });
      }
      if (dl.wig?.punten?.length >= 3) {
        const wq = dl.wig.punten.map((q) => { const w2 = naar(q); return [w2[0], w2[1], z0 + (Number(dl.wig.h) || 0)]; });
        dekken.push({ p: wq.length === 3 ? [...wq, wq[2]] : wq.slice(0, 4), kleur: plaat(st.plaat) });
        for (const [q1, q2] of dl.wig.randen || []) { const a = naar(q1); const b = naar(q2); const h = z0 + (Number(dl.wig.h) || 0); leuning.push({ a: [a[0], a[1], h], b: [b[0], b[1], h], H: leuningHoogte(dl.wig.lsoort) }); }
      }
    }
    if (dekken.length) scene.stellingen.push({ id: it.id, naam: it.naam || '', z0, dekken, palen, leuning });
  }
  // Doeken op de leuning van een brug: op het dek (nulpeil van de stelling + hoogte van het dek op die plek).
  for (const d of scene.doeken) { if (!d.brug || !d.hs) continue; const st = scene.stellingen.find((x) => x.id === d.brug); if (st) d.basis = d.hs.map((h) => st.z0 + h); }
  return scene;
}
// Een lijn evenwijdig verschuiven naar de kant waar k naar wijst, met verstek in de knikken (hoogstens 3 keer de afstand).
export function naastLijn(pts, k, afst) {
  if (pts.length < 2) return pts.map((q) => [q[0] + k[0] * afst, q[1] + k[1] * afst]);
  const nrm = (a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
  const n0 = nrm(pts[0], pts[1]); const kant = n0[0] * k[0] + n0[1] * k[1] >= 0 ? 1 : -1;
  return pts.map((q, i) => {
    const na = i > 0 ? nrm(pts[i - 1], q) : null; const nb = i < pts.length - 1 ? nrm(q, pts[i + 1]) : null;
    let m = na && nb ? [na[0] + nb[0], na[1] + nb[1]] : (na || nb); const ml = Math.hypot(m[0], m[1]); if (!(ml > 1e-6)) m = na || nb; else m = [m[0] / ml, m[1] / ml];
    const cos = na && nb ? Math.max(1 / 3, m[0] * na[0] + m[1] * na[1]) : 1;
    return [q[0] + (m[0] * kant * afst) / cos, q[1] + (m[1] * kant * afst) / cos];
  });
}
// Verticale beeldhoek (graden) van een 16:9-beeld bij een horizontale hoek.
export const verticaleHoek = (hor, verhouding = 16 / 9) => (2 * Math.atan(Math.tan((hor * Math.PI) / 360) / verhouding) * 180) / Math.PI;
