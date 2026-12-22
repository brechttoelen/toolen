'use client';

import { Icoon } from './iconen';
import { kaartOnderAan, zetKaartOnder } from './kaartonder';
// Tent in echte 3D (three.js), zoals de stellingbouwer: licht, schaduw, bedrukte doeken, oplichten onder de muis,
// klikken op wanden, panelen en dakvlakken, slepen van een intergevel naar een ander spant en ontwerpen erop slepen.
// De tent zelf komt uit tentTeken() (TentStudio): dezelfde stukken als de 2D-weergave, in wereldcoördinaten.
import { useEffect, useMemo, useRef, useState } from 'react';
import { wereld, omkader, standpunt } from './StellingDrieGL';
import { doekTegels } from './doekbeeld';

const V = (T, p) => new T.Vector3(p[0], p[2], -p[1]);
// Aluminium van tentprofielen (naturel, wit, zwart): rechthoekig profiel en mat geborsteld metaal.
const ALU_KL = new Set(['#9CA3AF', '#E5E7EB', '#374151']);
const HOUT = new Set(['#A47148', '#8B5E34', '#7A4E2D']);

// Licht en omgeving voor een echtere weergave: zachte omgevingsreflecties (voor aluminium en PVC), filmische
// tooncurve, warm zonlicht en dezelfde lichtgrijze grond met raster als de andere bouwers. rend = de renderer die de omgevingskaart maakt.
// Lagere zon dan bij de stelling: meer licht-donker op het doek, zodat de vorm van het dak leest.
export function zonLaag(w, c, r) {
  if (!w.zon) return; w.zon.position.set(c.x + r * 1.5, r * 1.25, c.z + r * 1.1); w.zon.target.position.copy(c); const sh = w.zon.shadow.camera; sh.left = -r * 2; sh.right = r * 2; sh.top = r * 2; sh.bottom = -r * 2; sh.far = r * 8; sh.updateProjectionMatrix();
  // Buitenbeeld: de grond vervaagt naar de horizon en onder het object ligt een zachte contactschaduw.
  if (w.scene.fog) { w.scene.fog.near = r * 5; w.scene.fog.far = r * 24; if (w.grond) w.grond.scale.set(r * 60, r * 60, 1); } // de grond loopt door tot voorbij de horizon
  if (w.contact) { w.contact.position.set(c.x, 0.006, c.z); w.contact.scale.set(r * 3.2, r * 3.2, 1); }
}
// Kleine, herhaalbare texturen uit een canvas (geen bestanden): korrel voor de grond, verloop voor de lucht, vlek voor de contactschaduw.
function doekje(T, b, h, teken) { const cv = document.createElement('canvas'); cv.width = b; cv.height = h; teken(cv.getContext('2d'), b, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t; }
export function buitenBeeld(T, w) {
  const HORIZON = '#E8EDF2';
  w.scene.background = doekje(T, 4, 256, (g, b, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#A9C6E4'); v.addColorStop(0.45, '#D3E2F0'); v.addColorStop(0.62, HORIZON); v.addColorStop(1, HORIZON); g.fillStyle = v; g.fillRect(0, 0, b, h); });
  w.scene.fog = new T.Fog(HORIZON, 60, 400);
  if (w.grond?.material) {
    // Fijne korrel zoals asfalt of verdichte steenslag, zodat de grond geen egaal vlak is.
    const korrel = doekje(T, 256, 256, (g, b, h) => { g.fillStyle = '#C4C8CD'; g.fillRect(0, 0, b, h); let z = 7; const rnd = () => { z = (z * 16807) % 2147483647; return z / 2147483647; }; for (let i = 0; i < 9000; i++) { const l = 176 + Math.floor(rnd() * 44); g.fillStyle = `rgba(${l},${l + 2},${l + 5},${0.25 + rnd() * 0.35})`; g.fillRect(rnd() * b, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6); } });
    korrel.wrapS = korrel.wrapT = T.RepeatWrapping; korrel.repeat.set(1, 1); korrel.anisotropy = 4;
    w.grond.material.polygonOffset = true; w.grond.material.polygonOffsetFactor = 4; w.grond.material.polygonOffsetUnits = 16; /* de grond wint nooit van een vloer of terras dat er vlak op ligt */
    w.grond.material.map = korrel; w.grond.material.color.set('#ffffff'); w.grond.material.roughness = 0.96; w.grond.material.envMapIntensity = 0.55; /* iets minder lucht op de grond: neutraal grijs, geen blauwe zweem */ w.grond.material.needsUpdate = true;
    // De grond wordt per bouwer geschaald: het korrelpatroon herhaalt om de 3 m.
    w.grond.onBeforeRender = () => { korrel.repeat.set(Math.max(1, w.grond.scale.x / 3), Math.max(1, w.grond.scale.y / 3)); };
  }
  const vlek = doekje(T, 128, 128, (g, b, h) => { const v = g.createRadialGradient(b / 2, h / 2, 0, b / 2, h / 2, b / 2); v.addColorStop(0, 'rgba(20,24,32,0.34)'); v.addColorStop(0.45, 'rgba(20,24,32,0.16)'); v.addColorStop(1, 'rgba(20,24,32,0)'); g.fillStyle = v; g.fillRect(0, 0, b, h); });
  const contact = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: vlek, transparent: true, depthWrite: false, toneMapped: false })); contact.rotation.x = -Math.PI / 2; contact.renderOrder = -1; contact.name = 'contact'; w.scene.add(contact); w.contact = contact;
  for (const o of w.scene.children) if (o.name === 'raster' && o.material) o.material.opacity *= 0.7; // het raster blijft, maar stiller
}
export async function sfeer(T, rend, w, { grond = '#C9CDD2', buiten = false } = {}) {
  try {
    const pm = new T.PMREMGenerator(rend);
    if (buiten) {
      // Spiegelingen van een buitenlucht in plaats van een studio: blauwe koepel, lichte horizon, warme grond en een heldere zonvlek.
      const om = new T.Scene(); const g = new T.SphereGeometry(50, 32, 16); const kl = []; const p = g.attributes.position; const c = new T.Color();
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50; if (y > 0) c.set('#B7CCE3').lerp(new T.Color('#EAF1F8'), Math.pow(1 - y, 2.2)); else c.set('#B9B5AC').lerp(new T.Color('#EAF1F8'), Math.pow(1 + y, 6)); kl.push(c.r * 1.7, c.g * 1.7, c.b * 1.7); } // helder genoeg om, zoals een studio-omgeving, ook als omgevingslicht te dienen
      g.setAttribute('color', new T.Float32BufferAttribute(kl, 3)); om.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      const zonV = new T.Mesh(new T.SphereGeometry(3.2, 16, 12), new T.MeshBasicMaterial({ color: new T.Color(18, 16.5, 14) })); zonV.position.set(24, 28, 20); om.add(zonV);
      w.scene.environment = pm.fromScene(om, 0.02).texture; w.scene.environmentIntensity = 0.6; g.dispose();
    } else {
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      w.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; w.scene.environmentIntensity = 0.45;
    }
    pm.dispose();
  } catch { /* zonder omgevingskaart: gewoon licht */ }
  rend.toneMapping = T.ACESFilmicToneMapping; rend.toneMappingExposure = 0.92;
  w.scene.background = new T.Color('#E9EEF3');
  w.scene.traverse((o) => { if (o.isHemisphereLight) { o.intensity = 0.7; o.groundColor?.set('#8B9096'); } if (o.isDirectionalLight) { o.intensity = 2.6; o.color.set('#FFF4E2'); } });
  if (w.grond?.material) { w.grond.material.color.set(grond); w.grond.material.roughness = 1; }
  if (buiten) {
    // Fotorealistischer: koel hemellicht tegenover warm zonlicht, zachtere en scherper getekende schaduw, lucht, horizon en korrelige grond.
    w.scene.traverse((o) => { if (o.isHemisphereLight) { o.color.set('#DCE9F8'); o.groundColor?.set('#9A958C'); o.intensity = 0.85; } if (o.isDirectionalLight) { o.intensity = 2.9; o.color.set('#FFF1DC'); o.shadow.mapSize.set(4096, 4096); o.shadow.radius = 3.5; o.shadow.bias = -0.0005; o.shadow.normalBias = 0.03; } });
    rend.toneMappingExposure = 0.98;
    try { buitenBeeld(T, w); } catch { /* zonder canvas: het gewone beeld */ }
  }
}
const PX = 0.016; // lijndikte (px in de 2D-tekening) → straal in meter
const leeg = (d) => !d || !Object.keys(d).length;
const zelfde = (a, b) => !!a && !!b && a.seg === b.seg && a.dak === b.dak && a.lid === b.lid && a.frame === b.frame && a.unit === b.unit && (a.pan == null || b.pan == null || a.pan === b.pan);

// Reliëf uit een canvas (geen bestanden): zeil met zachte plooien en een fijn weefsel, hout met nerf in de lengte van de plank.
// De vlakken krijgen UV's in meter; repeat bepaalt hoe vaak het patroon per meter terugkomt.
const HOUT_KLEUREN = new Set(['#B5A06B', '#A8935F', '#BFAB77', '#9B8755', '#DDD0A6', '#D2C497', '#E3D7AF', '#CDBE8F', '#C9BB8C', '#C9A26B', '#D2B48C', '#B07A4A']);
let relief = null;
function reliefVan(T) {
  if (relief || typeof document === 'undefined') return relief;
  let z = 11; const rnd = () => { z = (z * 16807) % 2147483647; return z / 2147483647; };
  const maak = (teken) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); teken(g); const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
  const zeil = maak((g) => {
    // Zachte plooien: grote, vage vlekken die over de rand doorlopen (naadloos herhalen).
    for (let i = 0; i < 26; i++) { const x = rnd() * 256; const y = rnd() * 256; const r = 30 + rnd() * 60; const l = rnd() > 0.5 ? 255 : 0; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { const v = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); v.addColorStop(0, `rgba(${l},${l},${l},0.30)`); v.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = v; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
    // Fijn weefsel.
    g.globalAlpha = 0.05; g.fillStyle = '#000'; for (let i = 0; i < 256; i += 4) { g.fillRect(i, 0, 1, 256); g.fillRect(0, i, 256, 1); } g.globalAlpha = 1;
  });
  zeil.repeat.set(0.3, 0.3);
  const hout = maak((g) => {
    // Nerf: lange, onregelmatige strepen in de v-richting.
    for (let i = 0; i < 220; i++) { const x = rnd() * 256; const l = rnd() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${l},${l},${l},${0.05 + rnd() * 0.12})`; g.fillRect(x, 0, 0.6 + rnd() * 2.2, 256); }
    for (let i = 0; i < 9; i++) { const x = rnd() * 256; const y = rnd() * 256; g.strokeStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(x, y, 3 + rnd() * 4, 8 + rnd() * 10, 0, 0, Math.PI * 2); g.stroke(); }
  });
  hout.repeat.set(3.2, 0.5);
  relief = { zeil, hout }; return relief;
}

// Alle stukken als meshes. Geeft de groep en de klikbare doelen (mesh → data).
export function primsGroep(T, prims, laad) { return bouw(T, prims, laad); }
function bouw(T, prims, laad) {
  const groep = new T.Group(); const mats = new Map(); const doelen = [];
  const mat = (kleur, op = 1, extra = {}) => {
    const isHout = !!extra.hout || HOUT_KLEUREN.has(String(kleur || '').toUpperCase()); const rl = extra.uv ? reliefVan(T) : null;
    const k = `${kleur}|${op}|${extra.metaal ? 1 : 0}|${extra.alu ? 1 : 0}|${isHout ? 1 : 0}|${rl ? 1 : 0}`;
    // PVC en doek: licht glanzend; transparant PVC en glas: glad; aluminium: geborsteld metaal; hout: mat.
    const ruw = extra.alu ? 0.34 : extra.metaal ? 0.45 : extra.hout ? 0.8 : op < 0.5 ? 0.12 : 0.62; const met = extra.alu ? 0.8 : extra.metaal ? 0.45 : 0;
    if (!mats.has(k)) {
      const basis = { color: kleur || '#ffffff', roughness: ruw, metalness: met, transparent: op < 1, opacity: op, side: T.DoubleSide, depthWrite: op >= 0.6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
      // Echter materiaal per soort: zeil en PVC met de zachte glans van gecoat doek, helder PVC en glas met scherpe spiegeling van de lucht,
      // aluminium geborsteld met een laklaagje, hout mat met een heel lichte glans op de nerf.
      let m;
      if (extra.alu) m = new T.MeshPhysicalMaterial({ ...basis, roughness: 0.32, metalness: 0.85, envMapIntensity: 0.85, clearcoat: 0.25, clearcoatRoughness: 0.35 });
      else if (extra.metaal) m = new T.MeshStandardMaterial({ ...basis, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.3 }); // staal en verzinkt: niet uitgebleekt door de heldere lucht
      else if (isHout) m = new T.MeshPhysicalMaterial({ ...basis, roughness: 0.78, envMapIntensity: 0.3, sheen: 0.25, sheenRoughness: 0.7, sheenColor: new T.Color('#F3E3C3'), ...(rl ? { bumpMap: rl.hout, bumpScale: 3 } : {}) });
      else if (op < 0.5) m = new T.MeshPhysicalMaterial({ ...basis, roughness: 0.06, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1 });
      else m = new T.MeshPhysicalMaterial({ ...basis, roughness: 0.58, envMapIntensity: 0.5, sheen: 0.45, sheenRoughness: 0.55, sheenColor: new T.Color('#ffffff'), clearcoat: 0.12, clearcoatRoughness: 0.6, emissive: new T.Color(kleur || '#ffffff'), emissiveIntensity: 0.07 /* zeil laat wat licht door: nooit helemaal dof in de schaduw */, ...(rl && op >= 0.9 ? { bumpMap: rl.zeil, bumpScale: 4 } : {}) });
      mats.set(k, m);
    }
    return mats.get(k);
  };
  const lijnMats = new Map(); const lijnMat = (kl) => { if (!lijnMats.has(kl)) lijnMats.set(kl, new T.LineBasicMaterial({ color: kl })); return lijnMats.get(kl); };
  const veelhoek = (pts, uv = null) => {
    const g = new T.BufferGeometry(); const pos = []; const uvs = [];
    for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { const v = V(T, q); pos.push(v.x, v.y, v.z); if (uv) uvs.push(...uv(q)); }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals(); return g;
  };
  const netMats = new Map();
  const netMat = (soort = 'lak', kl = '#C8CDD2') => {
    const k = `${soort}|${kl}`; if (netMats.has(k)) return netMats.get(k);
    const z = T.DoubleSide; let m;
    if (soort === 'lak') m = new T.MeshPhysicalMaterial({ color: kl, metalness: 0.25, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2, side: z });
    else if (soort === 'glas') m = new T.MeshPhysicalMaterial({ color: kl || '#0B1220', metalness: 0.2, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.8, side: z }); // getint glas, niet doorzichtig: geen holle wagen
    else if (soort === 'licht') m = new T.MeshStandardMaterial({ color: kl, emissive: kl, emissiveIntensity: 0.9, roughness: 0.2, side: z });
    else if (soort === 'velg') m = new T.MeshStandardMaterial({ color: kl, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.5, side: z });
    else if (soort === 'rubber') m = new T.MeshStandardMaterial({ color: kl, metalness: 0, roughness: 0.92, side: z });
    else m = new T.MeshStandardMaterial({ color: kl, metalness: 0.1, roughness: 0.55, side: z }); // kunststof
    netMats.set(k, m); return m;
  };
  const Y = new T.Vector3(0, 1, 0); const buis = new T.CylinderGeometry(1, 1, 1, 12, 1); const doos = new T.BoxGeometry(1, 1, 1);
  for (const p of prims) {
    if (p.k === 'vlak') {
      if (!p.vul || p.w.length < 3) continue;
      // UV's in meter in het vlak zelf: u langs de eerste rand (bij wanden horizontaal), v haaks daarop.
      const [q0, q1, q2] = p.w; const ux = q1[0] - q0[0]; const uy = q1[1] - q0[1]; const uz = (q1[2] || 0) - (q0[2] || 0); const ul = Math.hypot(ux, uy, uz) || 1;
      const U = [ux / ul, uy / ul, uz / ul]; const w2 = [q2[0] - q0[0], q2[1] - q0[1], (q2[2] || 0) - (q0[2] || 0)]; const dU = w2[0] * U[0] + w2[1] * U[1] + w2[2] * U[2];
      const Vr = [w2[0] - dU * U[0], w2[1] - dU * U[1], w2[2] - dU * U[2]]; const vl = Math.hypot(...Vr) || 1; const Vn = [Vr[0] / vl, Vr[1] / vl, Vr[2] / vl];
      const uvFn = (q) => { const d = [q[0] - q0[0], q[1] - q0[1], (q[2] || 0) - (q0[2] || 0)]; return [d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * Vn[0] + d[1] * Vn[1] + d[2] * Vn[2]]; };
      // Een open wand heeft enkel een klikvlak (dekking bijna 0): onzichtbaar in beeld, wel aanklikbaar. Anders hangt er een melkachtig vlies in de opening.
      const klikvlak = (p.op ?? 1) < 0.01;
      const m = new T.Mesh(veelhoek(p.w, uvFn), klikvlak ? (bouw.onzichtbaar ||= new T.MeshBasicMaterial({ visible: false })) : mat(p.vul, Math.max(0.12, p.op ?? 1), { uv: true }));
      m.castShadow = (p.op ?? 1) > 0.6; m.receiveShadow = true; groep.add(m);
      if (!leeg(p.data)) { m.userData.data = p.data; doelen.push(m); }
      // Randen van panelen, kaders en ramen (geen rand voor 'vul': dat zijn naadloze vlakken).
      if (p.rand && p.rand !== 'vul' && p.rand !== 'none') {
        const g = new T.BufferGeometry().setFromPoints([...p.w, p.w[0]].map((q) => V(T, q)));
        groep.add(new T.Line(g, lijnMat(p.rand)));
      }
    } else if (p.k === 'lijn') {
      const a = V(T, p.a); const b = V(T, p.b); const d = b.clone().sub(a); const L = d.length(); if (L < 0.005) continue;
      if (p.r || (p.w || 1) >= 1.2) {
        const r = p.r || Math.max(0.012, Math.min(0.07, (p.w || 1) * PX));
        const alu = ALU_KL.has(p.kl) && !p.r && r > 0.02; const hout = HOUT.has(p.kl);
        // Tentprofielen zijn rechthoekig (± 11 × 20 cm voor de staanders en spanten), de rest rond.
        const m = new T.Mesh(alu ? doos : buis, mat(p.kl, 1, { metaal: !hout, alu, hout }));
        m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, d.normalize());
        if (alu) {
          // Het doek ligt op de profielen: liggers en spanten zakken een halve profielhoogte onder het doek,
          // staanders stoppen net onder het dak (anders steken ze erdoor).
          const k = Math.min(1.5, r / 0.042); const hp = 0.15 * k; const vert = Math.abs(d.y) > 0.98;
          if (vert) { const kort = Math.min(hp * 0.6, L * 0.2); m.position.y -= kort / 2; m.scale.set(0.1 * k, L - kort, hp); }
          else { m.position.y -= hp / 2 + 0.005; m.scale.set(0.1 * k, L, hp); }
        } else m.scale.set(r, L, r);
        m.userData.staaf = true;
        m.castShadow = true; m.receiveShadow = true; groep.add(m);
        if (!leeg(p.data)) { m.userData.data = p.data; doelen.push(m); }
      } else groep.add(new T.Line(new T.BufferGeometry().setFromPoints([a, b]), lijnMat(p.kl)));
    } else if (p.k === 'net') {
      // Gladde mesh (bv. een wagen): gedeelde hoekpunten, zachte normalen, materiaal per soort.
      if (!p.pos?.length || !p.idx?.length) continue;
      const g = new T.BufferGeometry(); const pos = [];
      for (const q of p.pos) { const v = V(T, q); pos.push(v.x, v.y, v.z); }
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(p.idx); g.computeVertexNormals();
      const m = new T.Mesh(g, netMat(p.soort, p.kl)); m.castShadow = p.soort !== 'glas'; m.receiveShadow = true; groep.add(m);
      if (!leeg(p.data)) { m.userData.data = p.data; doelen.push(m); }
    } else if (p.k === 'balk') {
      // Rechthoekig profiel van a naar b (staal, hout …): d = [breedte, hoogte] van de doorsnede; de hoogte staat zo veel mogelijk verticaal.
      const a = V(T, p.a); const b = V(T, p.b); const dir = b.clone().sub(a); const L = dir.length(); if (L < 0.002) continue; dir.normalize();
      let zij = new T.Vector3().crossVectors(dir, Y); if (zij.lengthSq() < 1e-6) zij = new T.Vector3(1, 0, 0); zij.normalize();
      const op = new T.Vector3().crossVectors(zij, dir).normalize();
      const m = new T.Mesh(doos, mat(p.kl || '#6B7280', p.op ?? 1, { metaal: p.mat !== 'hout' && p.mat !== 'mat', hout: p.mat === 'hout' }));
      // Als plaats, draaiing en schaal (niet als losse matrix): zo kloppen ook de omkadering van het beeld en de oplichting bij kiezen.
      m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(zij, dir, op)); m.scale.set(p.d?.[0] || 0.05, L, p.d?.[1] || p.d?.[0] || 0.05); m.position.copy(a).add(b).multiplyScalar(0.5);
      m.castShadow = true; m.receiveShadow = true; groep.add(m);
      if (!leeg(p.data)) { m.userData.data = p.data; doelen.push(m); }
    } else if (p.k === 'doos') {
      const m = new T.Mesh(new T.BoxGeometry(p.s[0], p.s[2], p.s[1]), mat(p.kl || '#6B7280', 1, { metaal: true })); m.position.copy(V(T, p.p)); if (p.rot) m.rotation.y = p.rot; m.castShadow = true; m.receiveShadow = true; groep.add(m);
    } else if (p.k === 'voet') {
      const m = new T.Mesh(new T.BoxGeometry(0.3, 0.02, 0.3), mat('#6B7280', 1, { metaal: true })); m.position.copy(V(T, p.p)).add(new T.Vector3(0, 0.01, 0)); m.receiveShadow = true; groep.add(m);
    } else if (p.k === 'beeld' && p.href) {
      // Affien: A = linksboven, B = rechtsboven, C = linksonder van het beeld; omtrek = het zichtbare deel.
      const vlakMet = (A, B, C, omtrek, m2) => {
        const e1 = B.map((v, i) => v - A[i]); const e2 = C.map((v, i) => v - A[i]);
        const d11 = e1.reduce((s, v) => s + v * v, 0); const d22 = e2.reduce((s, v) => s + v * v, 0); const d12 = e1.reduce((s, v, i) => s + v * e2[i], 0); const det = d11 * d22 - d12 * d12 || 1;
        const uv = (q) => { const r = q.map((v, i) => v - A[i]); const r1 = r.reduce((s, v, i) => s + v * e1[i], 0); const r2 = r.reduce((s, v, i) => s + v * e2[i], 0); const u = (r1 * d22 - r2 * d12) / det; const w = (r2 * d11 - r1 * d12) / det; return [u, 1 - w]; };
        const m = new T.Mesh(veelhoek(omtrek || [A, B, B.map((v, i) => v + C[i] - A[i]), C], uv), m2); m.receiveShadow = true; groep.add(m);
      };
      const m2 = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: T.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const pl = p.plaats;
      if (!pl) { vlakMet(p.A, p.B, p.C, p.omtrek, m2); laad(p.href, (tx) => { m2.map = tx; m2.needsUpdate = true; }); continue; }
      // Doek met plaatsing (vullen, passend, herhalen): de tegels pas als de verhouding van het beeld gekend is.
      laad(p.href, (tx) => {
        m2.map = tx; m2.needsUpdate = true;
        const rv = pl.rv || (tx.image?.width && tx.image?.height ? tx.image.width / tx.image.height : 0);
        for (const [x, y, w, h] of doekTegels(pl.W, pl.H, rv, pl.wijze, pl.start)) {
          const rm = pl.raam || [0, 0, pl.W, pl.H]; // raam = het stuk van het doek dat op dit vlak valt (één doek over meerdere frames)
          const xa = Math.max(rm[0], x); const xb = Math.min(rm[2], x + w); const ya = Math.max(rm[1], y); const yb = Math.min(rm[3], y + h);
          if (xb - xa < 0.005 || yb - ya < 0.005) continue;
          vlakMet(pl.Q(x, y), pl.Q(x + w, y), pl.Q(x, y + h), [pl.Q(xa, ya), pl.Q(xb, ya), pl.Q(xb, yb), pl.Q(xa, yb)], m2);
        }
      });
    }
  }
  return { groep, doelen };
}

// De tent als three-groep met de beelden geladen (voor de PDF).
export async function tentGroep(T, prims) {
  const tl = new T.TextureLoader(); tl.setCrossOrigin('anonymous'); const laders = [];
  const { groep } = bouw(T, prims, (href, zet) => laders.push(new Promise((ok) => tl.load(href, (tx) => { tx.colorSpace = T.SRGBColorSpace; zet(tx); ok(); }, undefined, ok))));
  await Promise.race([Promise.all(laders), new Promise((r) => setTimeout(r, 5000))]);
  return groep;
}

// Een licht overlay over de meshes van één doel (gekozen of onder de muis).
function gloed(T, meshes, kleur, op) {
  const g = new T.Group(); // Met dieptetest (en net vóór het vlak): zo licht enkel het zichtbare deel op, niet ook de achterkant van het dak erdoor.
  const m = new T.MeshBasicMaterial({ color: kleur, transparent: true, opacity: op, depthTest: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const x of meshes) { const c = new T.Mesh(x.geometry, m); c.position.copy(x.position); c.quaternion.copy(x.quaternion); c.scale.copy(x.scale).multiplyScalar(x.userData.staaf ? 1.6 : 1); c.renderOrder = 10; g.add(c); }
  return g;
}

// Foto van een tent (paneel, bibliotheek): één verborgen renderer voor alle foto's.
const fotoCache = new Map(); let rij = Promise.resolve(); let rend0 = null;
export function tentFoto(prims, sleutel, { b = 640, h = 360, hoek = 32, kantel = 24 } = {}) {
  const k = `${b}x${h}|${sleutel}`; if (fotoCache.has(k)) return fotoCache.get(k);
  const p = (rij = rij.then(async () => {
    const T = await import('three');
    if (!rend0) { rend0 = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend0.shadowMap.enabled = true; rend0.shadowMap.type = T.PCFSoftShadowMap; rend0.outputColorSpace = T.SRGBColorSpace; }
    rend0.setPixelRatio(2); rend0.setSize(b, h, false);
    const w = wereld(T); await sfeer(T, rend0, w, { buiten: true }); const laders = []; const tl = new T.TextureLoader(); tl.setCrossOrigin('anonymous');
    const { groep } = bouw(T, prims, (href, zet) => laders.push(new Promise((ok) => tl.load(href, (tx) => { tx.colorSpace = T.SRGBColorSpace; zet(tx); ok(); }, undefined, ok))));
    w.scene.add(groep); await Promise.race([Promise.all(laders), new Promise((r) => setTimeout(r, 4000))]);
    const { c, r } = omkader(T, w, groep); zonLaag(w, c, r); const cam = new T.PerspectiveCamera(32, b / h, 0.1, 2000); standpunt(cam, c, r, hoek, kantel, 0.62);
    rend0.render(w.scene, cam); const url = rend0.domElement.toDataURL('image/jpeg', 0.86);
    w.scene.traverse((o) => { o.geometry?.dispose?.(); }); return url;
  }).catch(() => null));
  fotoCache.set(k, p); if (fotoCache.size > 40) fotoCache.delete(fotoCache.keys().next().value);
  return p;
}

// kies(data, { meer }) = klik op een wand, paneel, frame, dakvlak of gekoppelde tent (null = ernaast); meer = met Shift of Ctrl.
// gekozen = één data of een lijst. drop krijgt als derde de ruwe data van het geraakte vlak.
// drop(data, sleepdata) = iets uit het palet erop gesleept. sleepInter(seg, x) = intergevel naar positie x (m) gesleept.
// sleepVrij(fase, data, grond, hit) = een stuk met data.sleep vrij verslepen over de grond (containerbouwer):
//   fase 'beweeg' | 'los'; grond = [x, y] in meters (zelfde assen als de prims); hit = data onder de muis (zonder het versleepte stuk).
// dropVrij(fase, grond, hit) = iets uit het palet over de grond slepen ('over') of loslaten ('los'). bevries = standpunt niet aanpassen.
export default function TentDrieGL({ prims, kies = null, drop = null, sleepInter = null, gekozen = null, hoek = 32, kantel = 24, onOver = null, sleepVrij = null, dropVrij = null, bevries = false, tip = '', markOp = 0.4, matenKnop = false, kaart = null, fotoAan = null }) {
  const stand = useRef([hoek, kantel]); // de gevraagde kijkhoek, ook voor de knop Passend
  const ref = useRef(null); const api = useRef(null); const [klaar, setKlaar] = useState(false); const [fout, setFout] = useState('');
  useEffect(() => {
    let weg = false; let rend = null; let ro = null; let ctl = null;
    (async () => {
      try {
        const T = await import('three'); const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
        if (weg || !ref.current) return;
        const el = ref.current; const w = el.clientWidth || 600; const h = el.clientHeight || 400;
        // Gsm en tablet: lichter beeld (kleinere schaduwkaart, geen nabewerking), anders laadt het soms maar half.
        const licht = (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) || Math.min(window.innerWidth, window.innerHeight) < 700;
        rend = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend.setPixelRatio(Math.min(licht ? 1.5 : 2, window.devicePixelRatio || 1)); rend.setSize(w, h);
        rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap; rend.outputColorSpace = T.SRGBColorSpace;
        el.appendChild(rend.domElement); rend.domElement.style.display = 'block';
        const wr = wereld(T); await sfeer(T, rend, wr, { buiten: true }); if (weg) return; const cam = new T.PerspectiveCamera(32, w / h, 0.1, 2000);
        if (licht && wr.zon) { wr.zon.shadow.mapSize.set(2048, 2048); wr.zon.shadow.map?.dispose?.(); wr.zon.shadow.map = null; }
        ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.maxPolarAngle = Math.PI / 2 - 0.03; ctl.screenSpacePanning = true;
        // Schaduw in hoeken en naden (omgevingsocclusie) als nabewerking. Lukt dat niet op dit toestel, dan blijft het gewone beeld.
        let nabew = null;
        if (!licht) try {
          const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all([import('three/examples/jsm/postprocessing/EffectComposer.js'), import('three/examples/jsm/postprocessing/RenderPass.js'), import('three/examples/jsm/postprocessing/GTAOPass.js'), import('three/examples/jsm/postprocessing/OutputPass.js')]);
          if (weg) return;
          const pr = rend.getPixelRatio(); const doel = new T.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: T.HalfFloatType, samples: 4 });
          const comp = new EffectComposer(rend, doel); comp.addPass(new RenderPass(wr.scene, cam));
          const ao = new GTAOPass(wr.scene, cam, w, h); ao.blendIntensity = 0.85; ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.2, thickness: 1.2, scale: 1.1, samples: 12, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
          comp.addPass(ao); comp.addPass(new OutputPass()); nabew = comp;
        } catch { nabew = null; }
        let raf = 0; const teken = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (ctl.update()) teken(); const over = () => { const ms = api.current?.matenScene; if (ms?.children.length) { rend.autoClear = false; rend.render(ms, cam); rend.autoClear = true; } api.current?.naTeken?.(); }; if (nabew) { try { nabew.render(); over(); return; } catch { nabew = null; } } rend.render(wr.scene, cam); over(); }); }; // maten apart erover: buiten de schaduw in de hoeken (AO), anders donkere vegen
        ctl.addEventListener('change', teken);
        ro = new ResizeObserver(() => { const W = el.clientWidth || 600; const H = el.clientHeight || 400; rend.setSize(W, H); nabew?.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); teken(); }); ro.observe(el);
        const tl = new T.TextureLoader(); tl.setCrossOrigin('anonymous'); const tex = new Map();
        const laad = (href, zet) => { if (tex.has(href)) { zet(tex.get(href)); return; } tl.load(href, (tx) => { tx.colorSpace = T.SRGBColorSpace; tex.set(href, tx); zet(tx); teken(); }); };
        api.current = { T, ...wr, cam, ctl, rend, teken, laad, groep: null, doelen: [] };
        setKlaar(true);
      } catch (e) { setFout(String(e?.message || e)); }
    })();
    return () => { weg = true; ro?.disconnect(); ctl?.dispose(); if (rend) { rend.dispose(); rend.domElement.remove(); } api.current = null; };
  }, []);
  // Tent (opnieuw) opbouwen; het standpunt blijft staan, behalve de eerste keer of bij een veel grotere/kleinere tent.
  const eerste = useRef(true);
  useEffect(() => {
    const a = api.current; if (!klaar || !a) return;
    if (a.groep) { a.scene.remove(a.groep); a.groep.traverse((o) => { if (o.geometry?.type === 'BufferGeometry') o.geometry.dispose(); }); }
    if (a.gloed) { a.scene.remove(a.gloed); a.gloed = null; } // de oplichting onder de muis hoort bij de vorige opbouw
    const { groep, doelen } = bouw(a.T, prims, a.laad); a.scene.add(groep); a.groep = groep; a.doelen = doelen;
    // Tijdens het slepen (bevries) blijven grond, zon en standpunt staan; anders schuift de ondergrond mee met de unit.
    const vast = bevries && a.grond && a.vasteGrond;
    const { c, r } = omkader(a.T, a, groep);
    if (vast) { a.grond.position.copy(a.vasteGrond.p); a.grond.scale.copy(a.vasteGrond.s); zonLaag(a, a.vasteGrond.c, a.vasteGrond.r); }
    else { zonLaag(a, c, r); if (a.grond) a.vasteGrond = { p: a.grond.position.clone(), s: a.grond.scale.clone(), c: c.clone(), r }; }
    a.thuis = (h = stand.current[0], k = stand.current[1]) => { standpunt(a.cam, c, r, h, k); a.ctl.target.copy(c); a.ctl.update(); a.teken(); };
    // Opnieuw in beeld brengen als het geheel duidelijk groter of kleiner wordt, of verschuift (bv. een unit erbij).
    const weg = a.vorigeC ? c.distanceTo(a.vorigeC) : 0;
    if (eerste.current || (!bevries && a.vorigeR && (r > a.vorigeR * 1.2 || r < a.vorigeR / 1.6 || weg > a.vorigeR * 0.35))) { eerste.current = false; a.thuis(); a.vorigeR = r; a.vorigeC = c.clone(); }
    a.teken();
  }, [klaar, prims]); // eslint-disable-line react-hooks/exhaustive-deps
  // Luchtfoto van de plek onder de constructie (kaart = { o: [lengte, breedte] } van de eerste ankerpunt).
  const [foto0, setFoto] = useState(() => (kaart ? kaartOnderAan() : false)); const foto = fotoAan == null ? foto0 : fotoAan; /* fotoAan: de bouwer beslist (eigen knop) */ const [fotoStaat, setFotoStaat] = useState('');
  useEffect(() => {
    const a = api.current; if (!klaar || !a) return;
    const weg0 = () => { if (a.foto) { a.scene.remove(a.foto); a.foto.traverse((o) => { o.material?.map?.dispose(); o.material?.dispose(); o.geometry?.dispose(); }); a.foto = null; } a.scene.children.forEach((o) => { if (o.name === 'raster') o.visible = true; }); a.teken(); };
    if (!kaart?.o || !foto || !a.groep) { weg0(); setFotoStaat(''); return; }
    let weg = false; setFotoStaat('laden');
    const box = new a.T.Box3().setFromObject(a.groep); const c = box.getCenter(new a.T.Vector3()); const r = Math.max(4, box.getSize(new a.T.Vector3()).length() / 2);
    const cx = Math.round(c.x / 5) * 5; const cy = Math.round(-c.z / 5) * 5; const S = Math.min(240, Math.max(80, Math.ceil((r * 10) / 20) * 20));
    import('./kaartonder').then(({ luchtfotoDoek }) => luchtfotoDoek(kaart.o, cx, cy, S)).then((res) => {
      if (weg || !api.current) return;
      if (!res) { weg0(); setFotoStaat('geen'); return; }
      const T = a.T; weg0();
      const tx = new T.CanvasTexture(res.doek); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
      // De foto in zijn eigen kleuren (geen licht, mist of tooncurve erop, anders wordt hij wit en wazig);
      // de schaduw van de constructie komt er apart op.
      const m = new T.Group(); m.name = 'luchtfoto'; m.position.set(res.cx, 0, -res.cy);
      const vlak = new T.Mesh(new T.PlaneGeometry(res.S, res.S), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }));
      vlak.rotation.x = -Math.PI / 2; vlak.position.y = 0.003; vlak.renderOrder = -2;
      const schaduw = new T.Mesh(new T.PlaneGeometry(res.S, res.S), new T.ShadowMaterial({ opacity: 0.32, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }));
      schaduw.rotation.x = -Math.PI / 2; schaduw.position.y = 0.004; schaduw.receiveShadow = true; schaduw.renderOrder = -1;
      m.add(vlak, schaduw);
      a.scene.add(m); a.foto = m; a.scene.children.forEach((o) => { if (o.name === 'raster') o.visible = false; });
      setFotoStaat(''); a.teken();
    }).catch(() => { if (!weg) setFotoStaat('geen'); });
    return () => { weg = true; };
  }, [klaar, prims, foto, kaart?.o?.[0], kaart?.o?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const vorigStand = useRef(`${hoek}|${kantel}`);
  useEffect(() => { stand.current = [hoek, kantel]; const k = `${hoek}|${kantel}`; if (k === vorigStand.current) return; vorigStand.current = k; api.current?.thuis?.(hoek, kantel); }, [hoek, kantel, klaar]);

  const kiesRef = useRef(kies); kiesRef.current = kies;
  const dropRef = useRef(drop); dropRef.current = drop;
  const interRef = useRef(sleepInter); interRef.current = sleepInter;
  const overRef = useRef(onOver); overRef.current = onOver;
  const vrijRef = useRef(sleepVrij); vrijRef.current = sleepVrij;
  const sleepToestand = useRef({ neer: null, sleep: null });
  const dropVrijRef = useRef(dropVrij); dropVrijRef.current = dropVrij;
  // Punt op de grond (z = 0) onder de muis, in prim-coördinaten [x, y].
  const grond = (e) => {
    const a = api.current; if (!a) return null; const r = a.rend.domElement.getBoundingClientRect(); const ray = new a.T.Raycaster();
    ray.setFromCamera(new a.T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), a.cam);
    const pt = new a.T.Vector3(); return ray.ray.intersectPlane(new a.T.Plane(new a.T.Vector3(0, 1, 0), 0), pt) ? [pt.x, -pt.z] : null;
  };
  // Wat ligt er onder de muis: het dichtste klikbare stuk (constructie zonder doel houdt de klik niet tegen).
  const pick = (e) => {
    const a = api.current; if (!a) return null; const r = a.rend.domElement.getBoundingClientRect();
    const ray = new a.T.Raycaster(); ray.setFromCamera(new a.T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), a.cam);
    const hit = ray.intersectObjects(a.doelen, false)[0]; return hit ? { data: hit.object.userData.data, punt: hit.point } : null;
  };
  const grondX = (e) => {
    const a = api.current; const r = a.rend.domElement.getBoundingClientRect(); const ray = new a.T.Raycaster();
    ray.setFromCamera(new a.T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), a.cam);
    const pt = new a.T.Vector3(); return ray.ray.intersectPlane(new a.T.Plane(new a.T.Vector3(0, 1, 0), 0), pt) ? pt.x : null;
  };
  useEffect(() => {
    const a = api.current; if (!klaar || !a) return undefined;
    const el = a.rend.domElement; let hover = null; let raf = 0; const D = sleepToestand.current; // D.neer en D.sleep blijven bewaard als de prims tijdens het slepen opnieuw opgebouwd worden
    const toon = (d) => {
      if (zelfde(d, hover) || (!d && !hover)) return; hover = d;
      if (a.gloed) { a.scene.remove(a.gloed); a.gloed = null; }
      if (d) { a.gloed = gloed(a.T, a.doelen.filter((m) => zelfde(m.userData.data, d)), '#60A5FA', 0.28); a.scene.add(a.gloed); }
      el.style.cursor = !d ? '' : d.seg?.startsWith('I-') && interRef.current ? 'ew-resize' : 'pointer'; a.teken();
    };
    const opNeer = (e) => {
      if (e.button !== 0) return; D.neer = [e.clientX, e.clientY];
      const h = pick(e); if (h?.data?.seg?.startsWith('I-') && interRef.current) { D.sleep = { seg: h.data.seg, bezig: false }; a.ctl.enabled = false; }
      else if (h?.data?.sleep && vrijRef.current) { D.sleep = { vrij: h.data, bezig: false, g0: grond(e) }; a.ctl.enabled = false; }
    };
    const opBeweeg = (e) => {
      if (D.sleep?.vrij) { if (!D.sleep.bezig && D.neer && Math.hypot(e.clientX - D.neer[0], e.clientY - D.neer[1]) > 5) D.sleep.bezig = true; if (D.sleep.bezig) { const g = grond(e); const ev = { clientX: e.clientX, clientY: e.clientY }; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const h = pick(ev); vrijRef.current?.('beweeg', D.sleep?.vrij, g, h?.data && !zelfde(h.data, D.sleep?.vrij) ? h.data : null, D.sleep?.g0); }); } return; }
      if (D.sleep) { if (!D.sleep.bezig && D.neer && Math.hypot(e.clientX - D.neer[0], e.clientY - D.neer[1]) > 4) D.sleep.bezig = true; if (D.sleep.bezig) { const x = grondX(e); if (x != null) overRef.current?.({ inter: x }); } return; }
      if (e.buttons || !kiesRef.current) return;
      cancelAnimationFrame(raf); const ev = { clientX: e.clientX, clientY: e.clientY }; raf = requestAnimationFrame(() => toon(pick(ev)?.data || null));
    };
    const opLos = (e) => {
      if (D.sleep?.vrij) { const s = D.sleep; D.sleep = null; a.ctl.enabled = true; cancelAnimationFrame(raf); if (s.bezig) { D.neer = null; const h = pick(e); vrijRef.current?.('los', s.vrij, grond(e), h?.data && !zelfde(h.data, s.vrij) ? h.data : null, s.g0); return; } }
      if (D.sleep) { const s = D.sleep; D.sleep = null; a.ctl.enabled = true; overRef.current?.(null); if (s.bezig) { D.neer = null; const x = grondX(e); if (x != null) interRef.current?.(s.seg, x); return; } }
      if (!D.neer || !kiesRef.current) return; const d = Math.hypot(e.clientX - D.neer[0], e.clientY - D.neer[1]); D.neer = null; if (d > 5) return;
      kiesRef.current(pick(e)?.data || null, { meer: e.shiftKey || e.ctrlKey || e.metaKey });
    };
    const opWeg = () => { cancelAnimationFrame(raf); toon(null); };
    el.addEventListener('pointerdown', opNeer); el.addEventListener('pointermove', opBeweeg); el.addEventListener('pointerup', opLos); el.addEventListener('pointerleave', opWeg);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointerdown', opNeer); el.removeEventListener('pointermove', opBeweeg); el.removeEventListener('pointerup', opLos); el.removeEventListener('pointerleave', opWeg); };
  }, [klaar, prims]);
  // Gekozen stuk(ken) blauw.
  useEffect(() => {
    const a = api.current; if (!klaar || !a) return;
    if (a.mark) { a.scene.remove(a.mark); a.mark = null; }
    const lijst = Array.isArray(gekozen) ? a.doelen.filter((m) => gekozen.some((g) => zelfde(m.userData.data, g))) : gekozen ? a.doelen.filter((m) => zelfde(m.userData.data, gekozen)) : [];
    if (lijst.length) { a.mark = gloed(a.T, lijst, '#2563EB', markOp); a.scene.add(a.mark); }
    a.teken();
  }, [klaar, prims, gekozen, markOp]);
  // Maten (knop rechtsboven): maatlijnen op de constructie, buiten en doorgang apart aan of uit.
  const [maten, setMaten] = useState({ aan: false, buiten: true, doorgang: true }); const matenRef = useRef(null);
  useEffect(() => {
    const a = api.current; if (!klaar || !a) return undefined; let weg = false;
    const ruim = () => { if (a.maten) { a.matenScene?.remove(a.maten); a.maten.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); a.maten = null; } a.naTeken = null; if (matenRef.current) matenRef.current.innerHTML = ''; };
    ruim();
    if (maten.aan && a.groep) import('./maten3d').then(({ matenGroep }) => {
      if (weg || !api.current) return; ruim(); a.maten = matenGroep(a.T, a.groep, maten); if (!a.matenScene) a.matenScene = new a.T.Scene(); a.matenScene.add(a.maten);
      // Labels als HTML boven het beeld; na elke render op hun plek gezet.
      const doos = matenRef.current; const lab = a.maten.userData.labels || [];
      const els = lab.map((l) => { const e = document.createElement('span'); e.className = `fm-wz-maat${l.licht ? ' licht' : ''}`; e.textContent = l.tekst; doos?.appendChild(e); return e; });
      const v = new a.T.Vector3();
      a.naTeken = () => { const W = a.rend.domElement.clientWidth; const H = a.rend.domElement.clientHeight; lab.forEach((l, k) => { v.copy(l.p).project(a.cam); const zie = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2; els[k].style.display = zie ? '' : 'none'; els[k].style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -50%)`; }); };
      a.teken();
    });
    else a.teken();
    return () => { weg = true; };
  }, [klaar, prims, maten]);
  const zoom = (f) => { const a = api.current; if (!a) return; const d = a.cam.position.clone().sub(a.ctl.target).multiplyScalar(f); a.cam.position.copy(a.ctl.target).add(d); a.ctl.update(); a.teken(); };
  return (
    <div ref={ref} className="fm-wz fm-wz-gl" data-klaar={klaar ? '1' : '0'}
      onDragOver={drop || dropVrij ? (e) => { e.preventDefault(); const h = pick(e); if (dropVrij) dropVrijRef.current?.('over', grond(e), h?.data || null); else overRef.current?.(h?.data || null); } : undefined}
      onDragLeave={drop || dropVrij ? () => { if (dropVrij) dropVrijRef.current?.('weg', null, null); else overRef.current?.(null); } : undefined}
      onDrop={dropVrij ? (e) => { e.preventDefault(); const h = pick(e); dropVrijRef.current?.('los', grond(e), h?.data || null); } : drop ? (e) => { e.preventDefault(); overRef.current?.(null); const h = pick(e); if (h?.data) dropRef.current?.({ seg: h.data.seg || null, pan: h.data.pan != null ? Number(h.data.pan) : null, dak: h.data.dak ?? null, frame: !!h.data.frame }, e.dataTransfer.getData('text/fm-tent') || e.dataTransfer.getData('text/fm-doek'), h.data); } : undefined}>
      {fout && <div className="fm-sub" style={{ padding: 12 }}>3D kon niet starten: {fout}</div>}
      {matenKnop && <div ref={matenRef} className="fm-wz-maatlaag" aria-hidden="true" />}
      {(matenKnop || (kaart && fotoAan == null)) && (
        <div className="fm-wz-maten" onPointerDown={(e) => e.stopPropagation()}>
          {kaart && fotoAan == null && <button type="button" className={foto ? 'aan' : ''} aria-pressed={foto} title={fotoStaat === 'geen' ? 'Geen luchtfoto voor deze plek' : 'De luchtfoto van de plek onder de constructie'} onClick={() => setFoto((v) => { zetKaartOnder(!v); return !v; })}><Icoon naam="kaart" maat={16} /> {fotoStaat === 'laden' ? 'Luchtfoto…' : fotoStaat === 'geen' && foto ? 'Geen luchtfoto' : 'Luchtfoto'}</button>}
          {matenKnop && <button type="button" className={maten.aan ? 'aan' : ''} aria-pressed={maten.aan} onClick={() => setMaten((m) => ({ ...m, aan: !m.aan }))}><Icoon naam="liniaal" maat={16} /> Maten</button>}
          {matenKnop && maten.aan && (
            <div className="fm-chips">
              {[['buiten', 'Buiten'], ['doorgang', 'Doorgang']].map(([k, n]) => <button key={k} type="button" className={maten[k] ? 'aan' : ''} aria-pressed={maten[k]} onClick={() => setMaten((m) => ({ ...m, [k]: !m[k] }))}>{n}</button>)}
            </div>
          )}
        </div>
      )}
      <div className="fm-wz-zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Inzoomen" onClick={() => zoom(0.75)}><Icoon naam="plus" maat={14} /></button>
        <button type="button" aria-label="Uitzoomen" onClick={() => zoom(1 / 0.75)}><Icoon naam="min" maat={14} /></button>
        <button type="button" aria-label="Terug naar het geheel" title="Terug naar het geheel" onClick={() => api.current?.thuis?.()}><Icoon naam="herstel" maat={14} /></button>
      </div>
      <div className="fm-wz-hulp">Slepen = draaien · rechts slepen of Shift = verschuiven · scrollen = zoomen{sleepInter ? ' · intergevel verslepen = ander spant' : ''}{tip ? ` · ${tip}` : ''}</div>
    </div>
  );
}

// Kleine 3D-foto van een tent; tot die klaar is (of zonder WebGL) de 2D-tekening.
export function TentFotoBeeld({ prims, sleutel, terugval = null, maat = null, hoek = null }) {
  const [url, setUrl] = useState(null);
  const k = useMemo(() => `${sleutel}|${hoek ?? ''}`, [sleutel, hoek]);
  useEffect(() => { let weg = false; tentFoto(prims, k, { ...(maat ? { b: maat * 3, h: maat * 3 } : {}), ...(hoek != null ? { hoek } : {}) }).then((u) => { if (!weg) setUrl(u || null); }); return () => { weg = true; }; }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  // eslint-disable-next-line @next/next/no-img-element
  if (url && maat) return <img src={url} alt="" width={maat} height={maat} style={{ width: maat, height: maat, objectFit: 'cover', display: 'block' }} />;
  return url ? <div className="fm-wz mini fm-wz-foto"><img src={url} alt="3D-voorbeeld van de tent" /></div> : terugval;
}
