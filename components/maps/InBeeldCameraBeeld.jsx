'use client';

// Werkplek In beeld, stap 5: door de lens van een camera kijken. Een licht 3D-beeld (three.js) van wat binnen
// bereik ligt: grond met raster, het parcours, de afsluitingen op hun hoogte, de doeken per 5 m in de kleur en met
// de naam van de partner, hoge objecten als blokken, publiek achter de hekken en een paar renners op de fiets. Draaien en zoomen hier is
// alleen kijken: de camera op het plan verandert niet.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icoon } from './iconen';
import { cameraScene, verticaleHoek, hoekBijZoom, lensBeeld } from './inbeeldcamera';
import { fotoUrl, bboxStraal, maakFoto, wegenUrl, wegRingen } from './hoogte';
import { publiekeUrl } from './db';

const letterOp = (hex) => { const h = String(hex || '').replace('#', ''); if (h.length !== 6) return '#FFFFFF'; const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111827' : '#FFFFFF'; };
const meter = (v) => `${Math.round(v).toLocaleString('nl-BE')} m`;
const komma = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });

export default function InBeeldCameraBeeld({ cams, startId, r, items, elementenMap, grond = null, top = null, planNaam = '', onSluit }) {
  const [id, setId] = useState(startId);
  const cam = cams.find((c) => c.id === id) || cams[0];
  const [zoom, setZoom] = useState(1);
  const [draai, setDraai] = useState(0);
  const [kantel, setKantel] = useState(0); // omhoog of omlaag pannen, in graden tegenover de beginstand
  const [fout, setFout] = useState('');
  const houder = useRef(null);
  const drie = useRef(null); // { T, renderer, camera, scene3, teken }
  // De zoom loopt van groothoek tot tele, zoals bij de echte lens (een eigen beeldhoek telt als groothoek).
  const teleHoek = cam ? Math.min(cam.hoek, lensBeeld(cam.lens).tele || cam.hoek) : 1;
  const zoomMax = cam ? Math.max(1, Math.min(200, Math.tan((cam.hoek * Math.PI) / 360) / Math.tan((teleHoek * Math.PI) / 360))) : 1;
  const kijk = useRef({ zoom: 1, draai: 0, kantel: 0 }); kijk.current = { zoom, draai, kantel };
  // De luchtfoto rond de camera (zelfde straal als de scene): als grond in het beeld en om gras, zand en asfalt te herkennen.
  const [foto, setFoto] = useState(null); // { sleutel, beeld (canvas), data (maakFoto) }
  const fotoSleutel = cam ? `${cam.pos[0].toFixed(5)},${cam.pos[1].toFixed(5)},${Math.round(cam.bereik)}` : '';
  useEffect(() => {
    if (!cam) return undefined; let weg = false;
    const Rf = cam.bereik + 30; const bbox = bboxStraal(cam.pos, Rf); const n = Math.min(2048, Math.ceil((Rf * 2) / 0.4));
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      if (weg) return;
      try {
        const c = document.createElement('canvas'); c.width = n; c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n);
        const px = x.getImageData(0, 0, n, n).data; let wit = 0; for (let k = 0; k < px.length; k += 4 * 97) if (px[k] > 245 && px[k + 1] > 245 && px[k + 2] > 245) wit += 1;
        if (wit / (px.length / (4 * 97)) > 0.8) { setFoto({ sleutel: fotoSleutel, beeld: null, data: null }); return; } // buiten Vlaanderen: geen foto
        const data = maakFoto({ bbox, w: n, h: n, px }); setFoto({ sleutel: fotoSleutel, beeld: c, data });
        // De wegbanen uit het GRB erbij (asfalt); lukt dat niet, dan enkel de kleur van de foto.
        fetch(wegenUrl(bbox)).then((r2) => (r2.ok ? r2.json() : null)).then((gj) => { if (!weg && gj) setFoto({ sleutel: fotoSleutel, beeld: c, data: { ...data, wegen: wegRingen(gj) } }); }).catch(() => {});
      } catch { setFoto({ sleutel: fotoSleutel, beeld: null, data: null }); }
    };
    im.onerror = () => { if (!weg) setFoto({ sleutel: fotoSleutel, beeld: null, data: null }); };
    im.src = fotoUrl(bbox, n, n);
    return () => { weg = true; };
  }, [fotoSleutel]); // eslint-disable-line react-hooks/exhaustive-deps
  const fotoNu = foto?.sleutel === fotoSleutel ? foto : null;
  const scene = useMemo(() => (cam ? cameraScene({ cam, r, items, elementenMap, grond, top, foto: fotoNu?.data || null }) : null), [cam, r, items, elementenMap, grond, top, fotoNu]);
  const nr = cams.findIndex((c) => c.id === cam?.id);
  const kies = (d) => { const n = cams[(nr + d + cams.length) % cams.length]; if (n) { setId(n.id); setZoom(1); setDraai(0); setKantel(0); } };

  useEffect(() => {
    if (!scene || !houder.current) return undefined;
    let weg = false; let opruim = () => {};
    (async () => {
      let T;
      try { T = await import('three'); } catch { setFout('Het 3D-beeld kon niet geladen worden'); return; }
      if (weg || !houder.current) return;
      const vak = houder.current; const b = Math.max(320, vak.clientWidth); const h = Math.max(180, vak.clientHeight);
      let renderer;
      try { renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { setFout('Deze browser kan geen 3D tonen'); return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(b, h, false);
      renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; renderer.domElement.style.display = 'block';
      vak.appendChild(renderer.domElement);
      const R = (cam.bereik || 120) + 30; const lucht = new T.Color('#D5E0EC');
      const s3 = new T.Scene(); s3.background = lucht; s3.fog = new T.Fog(lucht, R * 0.9, R * 2.4);
      s3.add(new T.HemisphereLight(0xffffff, 0xb8bfb6, 2.6));
      const zon = new T.DirectionalLight(0xffffff, 1.6); zon.position.set(60, 120, 40); s3.add(zon);
      const afval = [];
      const mat = (kleur, extra = {}) => { const m = new T.MeshLambertMaterial({ color: kleur, ...extra }); afval.push(m); return m; };
      const voeg = (geo, m) => { afval.push(geo); const mesh = new T.Mesh(geo, m); s3.add(mesh); return mesh; };
      // Grond en raster van 5 m.
      const Z = scene.z; const tr = scene.terrein;
      // Onder hekken en doeken een over 2 m afgevlakte grond: een nadar staat strak, ook als het hoogtemodel per meter wat hobbelt.
      const Zg = tr ? (x, y) => (2 * Z(x, y) + Z(x + 2, y) + Z(x - 2, y) + Z(x, y + 2) + Z(x, y - 2)) / 6 : Z;
      const vlak = voeg(new T.PlaneGeometry(R * 4, R * 4), mat('#8F9470')); vlak.rotation.x = -Math.PI / 2;
      // De luchtfoto op de grond (de scene en de foto hebben dezelfde straal rond de camera).
      const fotoTx = fotoNu?.beeld ? new T.CanvasTexture(fotoNu.beeld) : null; if (fotoTx) { fotoTx.colorSpace = T.SRGBColorSpace; fotoTx.anisotropy = 8; afval.push(fotoTx); }
      const grondMat = fotoTx ? mat('#FFFFFF', { map: fotoTx }) : mat('#8F9470');
      if (fotoTx && !tr) { const fv = voeg(new T.PlaneGeometry((scene.terrein?.R || R) * 2, (scene.terrein?.R || R) * 2), grondMat); fv.rotation.x = -Math.PI / 2; fv.position.y = 0.005; }
      if (tr) {
        // Het terrein uit het hoogtemodel: een raster van punten rond de camera, elk op zijn hoogte tegenover de voet van de camera.
        const g = new T.PlaneGeometry(tr.R * 2, tr.R * 2, tr.n - 1, tr.n - 1); g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) { const i = Math.max(0, Math.min(tr.n - 1, Math.round((pos.getX(k) + tr.R) / tr.stap))); const j = Math.max(0, Math.min(tr.n - 1, Math.round((-pos.getZ(k) + tr.R) / tr.stap))); pos.setY(k, tr.z[j * tr.n + i]); }
        g.computeVertexNormals(); voeg(g, grondMat);
        vlak.position.y = tr.min - 0.4;
      } else {
        if (!fotoTx) { const raster = new T.GridHelper(Math.ceil((R * 2) / 5) * 5, Math.ceil((R * 2) / 5), 0x7F8562, 0x868B68); raster.position.y = 0.01; s3.add(raster); afval.push(raster.geometry, raster.material); }
      }
      // Parcours: een lint van hek tot hek op de grond, met de ondergrond uit de luchtfoto: vertrapt gras met een
      // modderig rijspoor, zand met bandensporen, asfalt of kale grond. Overal een textuur in de lengte (per 8 m).
      const spoorVan = (soort) => {
        const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
        const kl = { gras: ['#8E8A5E', ['rgba(110, 84, 52, 0.35)', 'rgba(122, 132, 80, 0.35)', 'rgba(70, 56, 38, 0.3)'], 'rgba(84, 62, 38, 0.7)'], zand: ['#D6CEBF', ['rgba(236, 230, 218, 0.5)', 'rgba(196, 184, 160, 0.35)', 'rgba(180, 166, 140, 0.3)'], 'rgba(170, 152, 120, 0.35)'], asfalt: ['#5E6166', ['rgba(90, 93, 98, 0.5)', 'rgba(110, 112, 116, 0.4)', 'rgba(70, 72, 76, 0.4)'], null], grond: ['#7D6646', ['rgba(100, 78, 50, 0.4)', 'rgba(120, 100, 70, 0.35)', 'rgba(70, 54, 36, 0.35)'], 'rgba(70, 52, 32, 0.6)'] }[soort] || null;
        const [basis, vlekken, spoorKl] = kl || ['#8E8A5E', ['rgba(110, 84, 52, 0.35)'], null];
        x.fillStyle = basis; x.fillRect(0, 0, 128, 256);
        let zaad = 7; const rnd = () => { zaad = (zaad * 16807) % 2147483647; return zaad / 2147483647; };
        const grof = soort === 'asfalt' ? 1.2 : 1;
        for (let i = 0; i < (soort === 'asfalt' ? 4000 : 1400); i++) { x.fillStyle = vlekken[Math.floor(rnd() * vlekken.length)]; x.fillRect(rnd() * 128, rnd() * 256, (1 + rnd() * 4) * grof, (1 + rnd() * (soort === 'asfalt' ? 2 : 8)) * grof); }
        if (spoorKl) {
          // Het rijspoor: een donkere baan in het midden met een paar fijne bandensporen.
          const gr = x.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(0, 0, 0, 0)'); gr.addColorStop(0.3, spoorKl); gr.addColorStop(0.5, spoorKl); gr.addColorStop(0.7, spoorKl); gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
          x.globalAlpha = 0.8; x.fillStyle = gr; x.fillRect(0, 0, 128, 256); x.globalAlpha = 1;
          x.strokeStyle = soort === 'zand' ? 'rgba(150, 124, 84, 0.5)' : 'rgba(55, 42, 28, 0.45)'; x.lineWidth = 1.2;
          for (const b of [50, 58, 64, 71, 79]) { x.beginPath(); x.moveTo(b, 0); for (let y = 0; y <= 256; y += 16) x.lineTo(b + Math.sin(y / 30 + b) * 2.5, y); x.stroke(); }
        }
        // De randen lopen zacht over in de grond (geen harde lijn tussen lint en luchtfoto).
        x.globalCompositeOperation = 'destination-in'; const rd = x.createLinearGradient(0, 0, 128, 0); rd.addColorStop(0, 'rgba(0,0,0,0)'); rd.addColorStop(0.08, 'rgba(0,0,0,1)'); rd.addColorStop(0.92, 'rgba(0,0,0,1)'); rd.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rd; x.fillRect(0, 0, 128, 256); x.globalCompositeOperation = 'source-over';
        const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.ClampToEdgeWrapping; tx.wrapT = T.RepeatWrapping; tx.anisotropy = 8; afval.push(tx);
        // Altijd boven de grond tekenen (geen grond die door het lint prikt).
        return mat('#FFFFFF', { map: tx, side: T.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      };
      const spoorMats = new Map(); const spoorMat = (k) => { if (!spoorMats.has(k)) spoorMats.set(k, spoorVan(k)); return spoorMats.get(k); };
      const DWARS = 4; // dwars op het lint 4 stroken, zodat het de grond ook in de breedte volgt
      for (const ruw of scene.parcours) {
        // Met terrein om de 1,5 m een punt (zoals de scene het levert); het lint ligt op de afgevlakte grond.
        const stuk = ruw;
        // In stukken per ondergrond, die elk het laatste punt van het vorige delen (geen naad).
        const runs = []; let b0 = 0;
        for (let i = 1; i < stuk.length; i++) if (stuk[i][4] !== stuk[b0][4]) { runs.push([b0, i]); b0 = i; }
        runs.push([b0, stuk.length - 1]);
        for (const [i0, i1] of runs) {
          if (i1 - i0 < 1) continue;
          const pos = []; const idx = []; const uv = []; const nor = []; let v = 0;
          for (let i = i0; i <= i1; i++) {
            if (i > i0) v += Math.hypot(stuk[i][0] - stuk[i - 1][0], stuk[i][1] - stuk[i - 1][1]) / 8;
            const a = stuk[Math.max(0, i - 1)]; const c = stuk[Math.min(stuk.length - 1, i + 1)]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
            const n = [-(c[1] - a[1]) / L, (c[0] - a[0]) / L]; const hl = stuk[i][2] ?? 2.5; const hr = stuk[i][3] ?? 2.5; const lift = tr ? 0.1 : 0.02;
            for (let k = 0; k <= DWARS; k++) {
              const f = k / DWARS; const o = hl - (hl + hr) * f; const q = [stuk[i][0] + n[0] * o, stuk[i][1] + n[1] * o];
              pos.push(q[0], Zg(q[0], q[1]) + lift, -q[1]); uv.push(f, v); nor.push(0, 1, 0);
            }
            if (i > i0) { const r0 = (i - 1 - i0) * (DWARS + 1); const r1 = r0 + DWARS + 1; for (let k = 0; k < DWARS; k++) idx.push(r0 + k, r1 + k, r0 + k + 1, r0 + k + 1, r1 + k, r1 + k + 1); }
          }
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
          voeg(g, spoorMat(stuk[i0][4] || 'gras'));
        }
      }
      // Afsluitingen naar de echte beelden van het parcours: een dranghek is een doorkijkhek met spijlen, paal en
      // net is oranje net op houten palen, een heras een hoog gaashek. Eén vlak per stuk, als instanties per soort.
      const hekBeeld = (soort) => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.clearRect(0, 0, 256, 128);
        if (soort === 'net') {
          x.fillStyle = 'rgba(240, 74, 46, 0.86)'; x.fillRect(0, 0, 256, 128); x.strokeStyle = 'rgba(190, 40, 20, 0.55)'; x.lineWidth = 1;
          for (let i = 0; i <= 256; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); }
          for (let k = 0; k <= 128; k += 6) { x.beginPath(); x.moveTo(0, k); x.lineTo(256, k); x.stroke(); }
        } else if (soort === 'heras') {
          x.strokeStyle = '#9AA3AE'; x.lineWidth = 2; for (let i = 4; i <= 252; i += 14) { x.beginPath(); x.moveTo(i, 4); x.lineTo(i, 124); x.stroke(); }
          x.lineWidth = 1.5; for (let k = 10; k <= 118; k += 18) { x.beginPath(); x.moveTo(4, k); x.lineTo(252, k); x.stroke(); }
          x.lineWidth = 6; x.strokeRect(4, 4, 248, 120);
        } else {
          // Dranghek van 2,5 m: buisframe met ronde hoeken en verticale spijlen, verzinkt.
          x.strokeStyle = '#B4BBC4'; x.lineWidth = 3; for (let i = 20; i <= 236; i += 13.5) { x.beginPath(); x.moveTo(i, 8); x.lineTo(i, 104); x.stroke(); }
          x.lineWidth = 7; x.lineJoin = 'round'; x.beginPath(); x.moveTo(10, 124); x.lineTo(10, 16); x.quadraticCurveTo(10, 6, 20, 6); x.lineTo(236, 6); x.quadraticCurveTo(246, 6, 246, 16); x.lineTo(246, 124); x.stroke();
          x.beginPath(); x.moveTo(10, 104); x.lineTo(246, 104); x.stroke();
        }
        const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; afval.push(tx);
        const m = new T.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: soort === 'net' ? 0 : 0.35, side: T.DoubleSide, depthWrite: soort !== 'net' }); afval.push(m); return m;
      };
      const soortVan = (d) => (d === 'net' || d === 'koord' ? 'net' : d === 'heras' || d === 'drape' ? 'heras' : 'hek');
      const perSoort = { hek: [], net: [], heras: [] };
      for (const hk of scene.hekken) perSoort[soortVan(hk.drager)].push(hk);
      const Y = new T.Vector3(0, 1, 0);
      for (const [soort, lijst] of Object.entries(perSoort)) {
        if (!lijst.length) continue;
        const g = new T.PlaneGeometry(1, 1); afval.push(g);
        const im = new T.InstancedMesh(g, hekBeeld(soort), lijst.length); const M = new T.Matrix4(); const Q = new T.Quaternion();
        lijst.forEach((hk, i) => {
          const dx = hk.b[0] - hk.a[0]; const dy = hk.b[1] - hk.a[1]; const L = Math.hypot(dx, dy) || 0.1; const H = soort === 'net' ? Math.min(hk.H, 1) : hk.H;
          // Het hek helt mee met de grond: de onderkant loopt van de hoogte bij het begin naar die bij het einde.
          const za = Zg(hk.a[0], hk.a[1]); const zb = Zg(hk.b[0], hk.b[1]);
          M.makeBasis(new T.Vector3(dx, zb - za, -dy), new T.Vector3(0, H, 0), new T.Vector3(dy / L, 0, dx / L));
          M.setPosition((hk.a[0] + hk.b[0]) / 2, (za + zb) / 2 + H / 2 + (soort === 'net' ? 0.1 : 0), -(hk.a[1] + hk.b[1]) / 2);
          im.setMatrixAt(i, M);
        });
        im.renderOrder = soort === 'net' ? 2 : 1; s3.add(im);
        if (soort === 'net') {
          // Houten palen waar het net aan hangt.
          const pg = new T.CylinderGeometry(0.045, 0.045, 1.25, 8); afval.push(pg);
          const palen = new T.InstancedMesh(pg, mat('#9A7B55'), lijst.length);
          lijst.forEach((hk, i) => { M.compose(new T.Vector3(hk.a[0], Zg(hk.a[0], hk.a[1]) + 0.625, -hk.a[1]), new T.Quaternion(), new T.Vector3(1, 1, 1)); palen.setMatrixAt(i, M); });
          s3.add(palen);
        }
      }
      // Doeken: per vak van 5 m een vlak met de kleur en de naam van de partner.
      const beelden = new Map();
      const beeldVan = (naam, kleur, beeld) => {
        const sleutel = `${kleur}|${naam}|${beeld || ''}`; if (beelden.has(sleutel)) return beelden.get(sleutel);
        if (beeld) {
          // Het echte ontwerp van 5 m van de partner; tot het geladen is de kleur van de partner.
          const m0 = new T.MeshBasicMaterial({ color: kleur || '#1D4ED8' }); afval.push(m0); beelden.set(sleutel, m0);
          new T.TextureLoader().load(publiekeUrl(beeld), (tx0) => { if (weg) { tx0.dispose(); return; } tx0.colorSpace = T.SRGBColorSpace; tx0.anisotropy = 8; afval.push(tx0); m0.map = tx0; m0.color.set('#FFFFFF'); m0.needsUpdate = true; drie.current?.teken(); });
          return m0;
        }
        // Zoals op de echte doeken: de naam een paar keer na elkaar op 5 m, niet één uitgerekt woord.
        const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d');
        x.fillStyle = kleur || '#1D4ED8'; x.fillRect(0, 0, 1024, 192); x.fillStyle = letterOp(kleur); x.textAlign = 'center'; x.textBaseline = 'middle';
        let px = 96; x.font = `700 ${px}px "IBM Plex Sans", system-ui, sans-serif`; const t = String(naam || '');
        while (px > 28 && x.measureText(t).width > 940) { px -= 6; x.font = `700 ${px}px "IBM Plex Sans", system-ui, sans-serif`; }
        const n = Math.max(1, Math.min(6, Math.floor(1024 / (x.measureText(t).width + px * 1.1))));
        for (let k = 0; k < n; k++) x.fillText(t, (1024 * (k + 0.5)) / n, 100);
        const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; afval.push(tx);
        const m = new T.MeshBasicMaterial({ map: tx }); afval.push(m); beelden.set(sleutel, m); return m;
      };
      const ruggen = new Map(); const achterVan = (kleur) => { const k = kleur || '#1D4ED8'; if (!ruggen.has(k)) { const c = new T.Color(k); c.lerp(new T.Color('#FFFFFF'), 0.35); const m = new T.MeshBasicMaterial({ color: c, side: T.BackSide }); afval.push(m); ruggen.set(k, m); } return ruggen.get(k); };
      for (const d of scene.doeken) {
        // Een strook die de lijn van het hek volgt en met de grond meehelt: geen losse panelen. Van voor gezien loopt
        // ze van links naar rechts, zodat de naam leesbaar staat; de achterkant is effen.
        let pts = d.pts && d.pts.length > 1 ? d.pts : [d.a, d.b];
        const dx = pts[pts.length - 1][0] - pts[0][0]; const dy = pts[pts.length - 1][1] - pts[0][1];
        let basis = d.basis && d.basis.length === pts.length ? d.basis : null;
        // Van op het parcours gezien van links naar rechts: zk = aan welke kant van de punten het parcours ligt (in een bocht
        // niet de rechte van begin naar einde, die kan dan omklappen).
        if (d.zk ? d.zk < 0 : (d.kijkt[0] * dy - d.kijkt[1] * dx) <= 0) { pts = [...pts].reverse(); if (basis) basis = [...basis].reverse(); }
        const lengtes = [0]; for (let i = 1; i < pts.length; i++) lengtes.push(lengtes[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const L = lengtes[lengtes.length - 1]; if (!(L > 0.3)) continue;
        const pos = []; const uv = []; const idx = [];
        pts.forEach((q, i) => { const z = basis ? basis[i] : Zg(q[0], q[1]); pos.push(q[0], z + d.z0, -q[1], q[0], z + d.z1, -q[1]); uv.push(lengtes[i] / L, 0, lengtes[i] / L, 1); if (i) { const o = (i - 1) * 2; idx.push(o, o + 2, o + 3, o, o + 3, o + 1); } });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        voeg(g, beeldVan(d.naam, d.kleur, d.beeld)); s3.add(new T.Mesh(g, achterVan(d.kleur)));
      }
      // Hoge objecten (tenten, containers, stellingen) als blokken op hun hoogte.
      const blokMat = mat('#F1F3F5'); const randMat = new T.LineBasicMaterial({ color: 0xAEB7C2 }); afval.push(randMat);
      for (const o of scene.objecten) {
        const vorm = new T.Shape(); o.ring.forEach((q, i) => (i ? vorm.lineTo(q[0], q[1]) : vorm.moveTo(q[0], q[1])));
        const g = new T.ExtrudeGeometry(vorm, { depth: o.H, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
        if (tr) g.translate(0, Math.min(...o.ring.map((q) => Z(q[0], q[1]))), 0);
        voeg(g, blokMat);
        const e = new T.EdgesGeometry(g); afval.push(e); s3.add(new T.LineSegments(e, randMat));
      }
      // Bomen en gebouwen uit het oppervlaktemodel: per vakje een blok tot de hoogte van de kruin of het dak.
      if (scene.opstand?.length) {
        // Gebouwen als blok in steengrijs; bomen als kruin (een bol tot de gemeten hoogte) op een stam.
        const geb = scene.opstand.filter((o) => !o.boom); const bom = scene.opstand.filter((o) => o.boom);
        const M2 = new T.Matrix4();
        if (geb.length) { const bg = new T.BoxGeometry(1, 1, 1); afval.push(bg); const im = new T.InstancedMesh(bg, mat('#B7B2A8'), geb.length); geb.forEach((o, i) => { M2.makeScale(o.stap, o.H, o.stap); M2.setPosition(o.x, o.z + o.H / 2, -o.y); im.setMatrixAt(i, M2); }); s3.add(im); }
        if (bom.length) {
          const kg = new T.IcosahedronGeometry(0.5, 1); afval.push(kg); const sg = new T.CylinderGeometry(0.12, 0.16, 1, 6); afval.push(sg);
          const ik = new T.InstancedMesh(kg, mat('#556B3F'), bom.length); const is2 = new T.InstancedMesh(sg, mat('#5B4636'), bom.length);
          bom.forEach((o, i) => {
            const kr = Math.min(o.H * 0.6, o.stap * 1.3); const wob = 0.85 + ((Math.sin(o.x * 3.1 + o.y * 1.7) + 1) / 2) * 0.3;
            M2.makeScale(o.stap * 1.25 * wob, kr, o.stap * 1.25 * wob); M2.setPosition(o.x, o.z + o.H - kr / 2, -o.y); ik.setMatrixAt(i, M2);
            M2.makeScale(1, o.H - kr * 0.8, 1); M2.setPosition(o.x, o.z + (o.H - kr * 0.8) / 2, -o.y); is2.setMatrixAt(i, M2);
          });
          s3.add(ik); s3.add(is2);
        }
      }
      // Bruggen en stellingen: dek per vak (vloer, helling), staanders en leuning, op de grond daar.
      if (scene.stellingen?.length) {
        const perKleur = new Map(); const buizen = []; const staanders = [];
        for (const st of scene.stellingen) {
          for (const d of st.dekken) {
            if (!perKleur.has(d.kleur)) perKleur.set(d.kleur, []); const lijst = perKleur.get(d.kleur);
            // De hoogtes komen absoluut uit de stellingbouwer (nulpeil van de stelling + hoogte van het dek).
            const top = d.p.map((q) => [q[0], q[2], -q[1]]); const onder = top.map((q) => [q[0], q[1] - 0.15, q[2]]);
            lijst.push(top, onder);
            for (let k = 0; k < 4; k++) { const a = top[k]; const b = top[(k + 1) % 4]; const c = onder[(k + 1) % 4]; const e = onder[k]; lijst.push([a, b, c, e]); }
          }
          for (const p of st.palen) if (p.z1 - p.z0 > 0.05) staanders.push([p.x, p.z0, -p.y, p.z1 - p.z0]);
          for (const l of st.leuning) {
            const za = l.a[2]; const zb = l.b[2];
            const regels = l.H >= 1.2 ? [l.H / 3, (2 * l.H) / 3, l.H] : l.H >= 0.6 ? [l.H / 2, l.H] : [l.H];
            for (const h of regels) buizen.push([[l.a[0], za + h, -l.a[1]], [l.b[0], zb + h, -l.b[1]]]);
            staanders.push([l.a[0], za, -l.a[1], l.H, true], [l.b[0], zb, -l.b[1], l.H, true]);
          }
        }
        for (const [kleur, vlakken] of perKleur) {
          const pos = []; const idx = [];
          for (const v of vlakken) { const o = pos.length / 3; v.forEach((q) => pos.push(q[0], q[1], q[2])); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
          voeg(g, mat(kleur, { side: T.DoubleSide }));
        }
        const metaal = mat('#A7B0BA'); const bg = new T.BoxGeometry(1, 1, 1); afval.push(bg);
        if (staanders.length) {
          const im = new T.InstancedMesh(bg, metaal, staanders.length); const M2 = new T.Matrix4();
          // Staanders onder het dek (van de grond tot het dek) en de korte palen van de leuning (boven het dek).
          staanders.forEach(([x, y, z, h], i) => { M2.makeScale(0.05, h, 0.05); M2.setPosition(x, y + h / 2, z); im.setMatrixAt(i, M2); });
          s3.add(im);
        }
        if (buizen.length) {
          const im = new T.InstancedMesh(bg, metaal, buizen.length); const M2 = new T.Matrix4();
          buizen.forEach(([a, b], i) => { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = d.length() || 0.01; const n = new T.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(0.045); M2.makeBasis(d, new T.Vector3(0, 0.045, 0), n); M2.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); im.setMatrixAt(i, M2); if (!(L > 0)) im.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); });
          s3.add(im);
        }
      }
      // Renners op ware lengte: een crossfiets (wielen van 0,68 m, wielbasis 1,04 m) met een renner in koersshirt,
      // in de rijrichting van het parcours. Eén groep per renner; de geometrieën worden gedeeld.
      const huid = mat('#D9A882'); const zwart = mat('#1F2328'); const band = mat('#2B2B2B'); const kader = mat('#9CA3AF');
      const wielG = new T.TorusGeometry(0.34, 0.028, 6, 24); afval.push(wielG);
      const buis = new T.CylinderGeometry(1, 1, 1, 8); afval.push(buis); const bol = new T.SphereGeometry(1, 12, 10); afval.push(bol);
      const OP = new T.Vector3(0, 1, 0);
      const staaf = (groep, a, b, r, m) => { const A = new T.Vector3(...a); const B = new T.Vector3(...b); const d = B.clone().sub(A); const L = d.length() || 0.01; const me = new T.Mesh(buis, m); me.scale.set(r, L, r); me.position.copy(A).add(B).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(OP, d.normalize()); groep.add(me); };
      const shirts = ['#C8102E', '#0057B8', '#F2C100', '#00843D', '#E5E7EB', '#FF6A13'];
      scene.renners.forEach((q, n) => {
        const gp = new T.Group(); const shirt = mat(shirts[n % shirts.length]);
        for (const xw of [-0.52, 0.52]) { const w = new T.Mesh(wielG, band); w.position.set(xw, 0.34, 0); gp.add(w); }
        // Kader: achternaaf, trapas, zadel, balhoofd, voornaaf (x vooruit, y omhoog, z opzij).
        const AN = [-0.52, 0.34, 0]; const TA = [-0.02, 0.3, 0]; const ZA = [-0.16, 0.86, 0]; const BH = [0.4, 0.84, 0]; const VN = [0.52, 0.34, 0];
        for (const [a, b] of [[AN, TA], [TA, ZA], [ZA, AN], [ZA, BH], [TA, BH], [BH, VN]]) staaf(gp, a, b, 0.018, kader);
        staaf(gp, [0.4, 0.9, -0.22], [0.4, 0.9, 0.22], 0.014, zwart);
        // Renner, licht voorovergebogen: heup, schouder, hoofd met helm, armen naar het stuur, benen op de pedalen.
        const HP = [-0.14, 0.98, 0]; const SC = [0.26, 1.34, 0];
        staaf(gp, HP, SC, 0.15, shirt);
        for (const z of [-0.17, 0.17]) staaf(gp, [0.26, 1.32, z], [0.4, 0.92, z * 1.2], 0.045, huid);
        staaf(gp, [-0.14, 0.98, 0.1], [0.12, 0.66, 0.11], 0.07, zwart); staaf(gp, [0.12, 0.66, 0.11], [0.06, 0.24, 0.11], 0.05, huid);
        staaf(gp, [-0.14, 0.98, -0.1], [0.0, 0.74, -0.11], 0.07, zwart); staaf(gp, [0.0, 0.74, -0.11], [-0.12, 0.36, -0.11], 0.05, huid);
        const hd = new T.Mesh(bol, huid); hd.scale.setScalar(0.11); hd.position.set(0.4, 1.48, 0); gp.add(hd);
        const hm = new T.Mesh(bol, shirt); hm.scale.set(0.15, 0.09, 0.12); hm.position.set(0.38, 1.56, 0); gp.add(hm);
        gp.position.set(q[0], Z(q[0], q[1]), -q[1]); gp.rotation.y = Math.atan2(q[3] ?? 0, q[2] ?? 1); s3.add(gp);
      });
      // Wagens: onderbak, cabine met donkere ruiten en vier wielen, als instanties (een parking kan veel wagens hebben).
      if (scene.wagens?.length) {
        const nW = scene.wagens.length; const doos = new T.BoxGeometry(1, 1, 1); afval.push(doos); const wiel = new T.CylinderGeometry(0.33, 0.33, 0.22, 14); afval.push(wiel);
        const lak = new T.MeshLambertMaterial({ color: '#FFFFFF' }); afval.push(lak); const ruit = mat('#1E293B'); const band2 = mat('#111827');
        const ib = new T.InstancedMesh(doos, lak, nW); const ic = new T.InstancedMesh(doos, ruit, nW); const iw = new T.InstancedMesh(wiel, band2, nW * 4);
        const M = new T.Matrix4(); const Q = new T.Quaternion(); const V = new T.Vector3(); const Sc = new T.Vector3(); const Qw = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);
        scene.wagens.forEach((w, i) => {
          const z0 = Zg(w.x, w.y); Q.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(w.r[1], w.r[0]));
          const naar = (lx, ly, lz) => { const v = new T.Vector3(lx, lz, -ly).applyQuaternion(Q); return v.add(new T.Vector3(w.x, z0, -w.y)); }; // lx vooruit, ly links, lz omhoog
          const hb = w.H * 0.48; M.compose(naar(0, 0, 0.28 + hb / 2), Q, Sc.set(w.L, hb, w.W)); ib.setMatrixAt(i, M); ib.setColorAt(i, new T.Color(w.kleur));
          const hc = w.H - 0.28 - hb; M.compose(naar(-w.L * 0.06, 0, 0.28 + hb + hc / 2), Q, Sc.set(w.L * 0.55, hc, w.W * 0.86)); ic.setMatrixAt(i, M);
          [[0.34, 0.5], [0.34, -0.5], [-0.33, 0.5], [-0.33, -0.5]].forEach(([fx, fy], k) => { M.compose(naar(w.L * fx, (w.W / 2 - 0.12) * Math.sign(fy), 0.33), Q.clone().multiply(Qw), V.set(1, 1, 1)); iw.setMatrixAt(i * 4 + k, M); });
        });
        s3.add(ib); s3.add(ic); s3.add(iw);
      }
      // LED-balkjes: zwarte kast met een lichtgevend scherm aan de parcourskant dat de partners laat zien.
      if (scene.leds?.length) {
        const pn = (r?.partners || []).filter((x) => x.naam);
        scene.leds.forEach((l, n) => {
          const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]); if (!(L > 0.3)) return;
          const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(32, Math.round((512 * l.H) / L)); const x = c.getContext('2d');
          x.fillStyle = '#05070A'; x.fillRect(0, 0, c.width, c.height);
          const delen = Math.max(1, Math.round(L / 2));
          for (let k = 0; k < delen; k++) {
            const p0 = pn.length ? pn[(n + k) % pn.length] : null; const x0 = (k * c.width) / delen; const bw = c.width / delen;
            x.fillStyle = p0?.kleur || '#1D4ED8'; x.fillRect(x0 + 2, 2, bw - 4, c.height - 4);
            x.fillStyle = '#FFFFFF'; x.font = `bold ${Math.round(c.height * 0.6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(p0?.naam || 'LED', x0 + bw / 2, c.height / 2, bw - 10);
          }
          // Ledraster: fijne donkere lijnen.
          x.fillStyle = 'rgba(0, 0, 0, 0.25)'; for (let yy = 0; yy < c.height; yy += 3) x.fillRect(0, yy, c.width, 1);
          const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; afval.push(tx);
          const m = new T.MeshBasicMaterial({ map: tx }); afval.push(m);
          // Van voor gezien loopt het beeld van links naar rechts: links = a als kijkt naar rechts van a→b draait.
          const d = [(l.b[0] - l.a[0]) / L, (l.b[1] - l.a[1]) / L]; const links = d[0] * l.kijkt[1] - d[1] * l.kijkt[0] > 0;
          const A = links ? l.b : l.a; const B = links ? l.a : l.b; const z0 = Zg((A[0] + B[0]) / 2, (A[1] + B[1]) / 2) + 0.05; const o = 0.02;
          const P = (q, h) => [q[0] + l.kijkt[0] * o, z0 + h, -(q[1] + l.kijkt[1] * o)];
          const pos = [...P(A, 0), ...P(B, 0), ...P(B, l.H), ...P(A, l.H)];
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
          const sm = voeg(g, m); sm.material.side = T.DoubleSide;
          const kast = voeg(new T.BoxGeometry(L, l.H + 0.04, 0.12), mat('#111317')); kast.position.set((l.a[0] + l.b[0]) / 2 - l.kijkt[0] * 0.05, z0 + l.H / 2, -((l.a[1] + l.b[1]) / 2 - l.kijkt[1] * 0.05)); kast.rotation.y = Math.atan2(d[1], d[0]);
        });
      }
      for (const md of scene.ledModules || []) { const bx = voeg(new T.BoxGeometry(1, 1.1, 1), mat('#1E3A8A')); bx.position.set(md.x, Zg(md.x, md.y) + 0.55, -md.y); bx.rotation.y = Math.atan2(md.r[1], md.r[0]); }
      // Publiek achter de hekken, zoals op de beelden van een cross: vooral donkere winterjassen, een broek, een hoofd en
      // vaak een muts. Benen, romp, hoofd en muts als instanties met eigen kleur en lengte.
      if (scene.publiek?.length) {
        const jas = ['#1F2933', '#111827', '#273449', '#3F3F46', '#4B3A2F', '#1E3A5F', '#2F3B2C', '#52525B', '#7F1D1D', '#B45309', '#E5E7EB', '#9D174D', '#CA8A04', '#0F766E'];
        const kansJas = [14, 14, 12, 10, 8, 8, 7, 6, 4, 3, 4, 3, 4, 3]; const somK = kansJas.reduce((a, b2) => a + b2, 0);
        const kiesJas = (k) => { let r0 = (k % 100) / 100 * somK; for (let q = 0; q < jas.length; q++) { r0 -= kansJas[q]; if (r0 < 0) return jas[q]; } return jas[0]; };
        const muts = ['#B91C1C', '#111827', '#1D4ED8', '#F59E0B', '#E5E7EB', '#15803D'];
        const nP = scene.publiek.length;
        const been = new T.CylinderGeometry(0.15, 0.13, 1, 7); afval.push(been); const romp = new T.CylinderGeometry(0.2, 0.22, 1, 9); afval.push(romp);
        const kop = new T.SphereGeometry(0.105, 10, 8); afval.push(kop); const mg = new T.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); afval.push(mg);
        const mr = new T.MeshLambertMaterial({ color: '#FFFFFF' }); afval.push(mr); const mm = new T.MeshLambertMaterial({ color: '#FFFFFF' }); afval.push(mm);
        const ib2 = new T.InstancedMesh(been, mat('#1F2328'), nP); const ir = new T.InstancedMesh(romp, mr, nP); const ih = new T.InstancedMesh(kop, huid, nP);
        const nM = scene.publiek.filter((q) => q[4]).length; const imu = nM ? new T.InstancedMesh(mg, mm, nM) : null; let km = 0;
        const M = new T.Matrix4(); const C = new T.Color();
        scene.publiek.forEach(([x, y, H, ci, mu], i) => {
          const z0 = Z(x, y); const b0 = H * 0.47; const r0 = H * 0.36;
          M.makeScale(1, b0, 1); M.setPosition(x, z0 + b0 / 2, -y); ib2.setMatrixAt(i, M);
          M.makeScale(1, r0, 1); M.setPosition(x, z0 + b0 + r0 / 2, -y); ir.setMatrixAt(i, M); ir.setColorAt(i, C.set(kiesJas(ci)));
          const kz = z0 + b0 + r0 + 0.11; M.makeScale(1, 1, 1); M.setPosition(x, kz, -y); ih.setMatrixAt(i, M);
          if (mu && imu) { M.setPosition(x, kz + 0.02, -y); imu.setMatrixAt(km, M); imu.setColorAt(km, C.set(muts[ci % muts.length])); km += 1; }
        });
        s3.add(ib2); s3.add(ir); s3.add(ih); if (imu) s3.add(imu);
      }
      const camera = new T.PerspectiveCamera(30, b / h, 0.3, R * 3); camera.position.set(0, scene.h, 0);
      const teken = () => {
        if (weg) return;
        const { zoom: z, draai: dr, kantel: kt } = kijk.current; const br = ((scene.richting + dr) * Math.PI) / 180; const ver = Math.max(15, Math.min(60, R * 0.25));
        camera.fov = verticaleHoek(Math.max(0.3, hoekBijZoom(scene.hoek, z)), camera.aspect); camera.updateProjectionMatrix();
        // Beginstand: richten op het parcours op afstand ver; kantelen draait de lens omhoog of omlaag zoals een echte kop.
        const basis = Math.atan2(Z(Math.sin(br) * ver, Math.cos(br) * ver) + 0.8 - scene.h, ver); const hoek = Math.max(-1.2, Math.min(0.6, basis + (kt * Math.PI) / 180));
        camera.lookAt(Math.sin(br) * ver, scene.h + Math.tan(hoek) * ver, -Math.cos(br) * ver);
        renderer.render(s3, camera);
      };
      const maat = () => { if (weg || !houder.current) return; const w = Math.max(320, vak.clientWidth); const hh = Math.max(180, vak.clientHeight); renderer.setSize(w, hh, false); camera.aspect = w / hh; teken(); };
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(maat) : null; ro?.observe(vak);
      drie.current = { renderer, teken }; teken();
      opruim = () => { ro?.disconnect(); for (const x of afval) { try { x.dispose?.(); } catch {} } try { renderer.dispose(); renderer.domElement.remove(); } catch {} drie.current = null; };
      if (weg) opruim();
    })();
    return () => { weg = true; opruim(); };
  }, [scene]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { drie.current?.teken(); }, [zoom, draai, kantel]);

  // Slepen = draaien, scrollen = zoomen (alleen kijken).
  const sleep = useRef(null);
  const neer = (e) => { sleep.current = { x: e.clientX, y: e.clientY, d: draai, k: kantel }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  // Slepen links en rechts = pannen, omhoog en omlaag = kantelen (de muis neemt het beeld mee, zoals bij een kaart).
  const beweeg = (e) => { if (!sleep.current || !cam) return; const b = houder.current?.clientWidth || 800; const h = houder.current?.clientHeight || 450; setDraai(sleep.current.d - ((e.clientX - sleep.current.x) / b) * hoekBijZoom(cam.hoek, zoom)); setKantel(Math.max(-60, Math.min(35, sleep.current.k + ((e.clientY - sleep.current.y) / h) * (verticaleHoek(hoekBijZoom(cam.hoek, zoom)))))); };
  const los = () => { sleep.current = null; };
  const wiel = (e) => setZoom((z) => Math.max(1, Math.min(zoomMax, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
  const bewaar = () => {
    const c = drie.current?.renderer?.domElement; if (!c) return;
    drie.current.teken();
    c.toBlob((blob) => { if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Camerabeeld ${[planNaam, cam.naam].filter(Boolean).join(' ')}.png`.replace(/[\\/:*?"<>|]/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/png');
  };
  useEffect(() => { const t = (e) => { if (e.key === 'Escape') onSluit(); if (e.key === 'ArrowRight' && !/INPUT|SELECT/.test(e.target?.tagName || '')) kies(1); if (e.key === 'ArrowLeft' && !/INPUT|SELECT/.test(e.target?.tagName || '')) kies(-1); }; window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t); }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cam) return null;
  const partners = (r?.partners || []).filter((x) => (cam.inBeeld?.[x.id] || 0) > 0);
  return (
    <div className="fm-ws fm-ib-beeld" role="dialog" aria-label={`Camerabeeld van ${cam.naam}`}>
      <div className="fm-ws-kop">
        <button type="button" className="fm-knop" onClick={onSluit}><Icoon naam="terug" maat={14} /> Terug naar de kaart</button>
        <strong>Camerabeeld · {cam.naam}</strong>
        <span className="fm-sub">{[cam.lens || null, `Lens op ${komma(Math.round(cam.h * 100) / 100)} m`, `Beeldhoek ${komma(Math.round(hoekBijZoom(cam.hoek, zoom) * 10) / 10)}°`, scene?.terrein ? `Terrein ${komma(Math.round(scene.terrein.min * 10) / 10)} tot ${komma(Math.round(scene.terrein.max * 10) / 10)} m tegenover de camera` : null, scene?.opstand ? `Bomen en gebouwen: ${scene.opstand.length} vakjes` : null].filter(Boolean).join(' · ')}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="fm-knop" aria-label="Vorige camera" onClick={() => kies(-1)}><Icoon naam="chevronlinks" maat={14} /></button>
        <select aria-label="Camera" value={cam.id} onChange={(e) => { setId(e.target.value); setZoom(1); setDraai(0); setKantel(0); }}>{cams.map((c) => <option key={c.id} value={c.id}>{c.naam}</option>)}</select>
        <button type="button" className="fm-knop" aria-label="Volgende camera" onClick={() => kies(1)}><Icoon naam="chevronrechts" maat={14} /></button>
        <label className="fm-ib-zoom">Zoom<input type="range" min="0" max="1" step="0.001" disabled={zoomMax <= 1.001} value={zoomMax > 1.001 ? Math.log(zoom) / Math.log(zoomMax) : 0} onChange={(e) => setZoom(Math.max(1, Math.min(zoomMax, Math.exp(Number(e.target.value) * Math.log(zoomMax)))))} /><b>{komma(Math.round(zoom * 10) / 10)}×</b></label>
        <button type="button" className="fm-knop" onClick={() => { setZoom(1); setDraai(0); setKantel(0); }}>Beginstand</button>
        <button type="button" className="fm-knop zwart" onClick={bewaar}><Icoon naam="fotocamera" maat={14} /> Beeld bewaren als PNG</button>
      </div>
      <div className="fm-ib-beeldvak">
        <div className="fm-ib-kader" ref={houder} onPointerDown={neer} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los} onWheel={wiel}>
          {fout && <div className="fm-ib-fout">{fout}</div>}
        </div>
      </div>
      <div className="fm-ib-voet">
        <span>Slepen = pannen en kantelen · scrollen = zoomen · pijltoetsen = volgende camera · dit beeld wijzigt de camera niet</span>
        <span style={{ flex: 1 }} />
        {partners.length > 0 ? partners.map((x) => <span key={x.id} className="p"><b>{x.naam}</b> {meter(cam.inBeeld[x.id])}</span>) : <span>Geen doeken in beeld</span>}
      </div>
    </div>
  );
}
