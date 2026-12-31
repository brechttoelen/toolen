// Binnen rondkijken: één breed beeld van 360 graden (cilinder), recht getekend zoals een gewone foto. Geen 3D op de gsm.
export const BLIK = (78 * Math.PI) / 180; // hoe breed je kijkt
// Per kolom op het scherm: waar in het brede beeld, en hoe hoog. Zo blijven rechte lijnen recht.
export function kolommen(breed, hoog, beeldB, beeldH, blik = BLIK, stap = 2) {
  const f = breed / 2 / Math.tan(blik / 2); const R = beeldB / (2 * Math.PI); const uit = [];
  for (let x = 0; x < breed; x += stap) { const h = Math.atan((x + stap / 2 - breed / 2) / f); const half = Math.min(beeldH / 2, (hoog / 2 / f) * Math.cos(h) * R); uit.push({ x, h, y: beeldH / 2 - half, d: half * 2 }); }
  return uit;
}
export function rondkijken(doek, url, { fout }) {
  const c = doek.getContext('2d'); const im = new Image(); let kijk = 0; let vaart = 0; let raf = 0; let pak = null; let K = []; let klaar = false; const rustig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const teken = () => { if (!klaar) return; const B = im.naturalWidth; const br = B / (2 * Math.PI); for (const k of K) { const s = (((kijk + k.h) * br) % B + B) % B; c.drawImage(im, Math.min(s, B - 2), k.y, 2, k.d, k.x, 0, 2.5, doek.height); } };
  const loop = () => { raf = 0; if (!doek.isConnected) return; if (!pak) { kijk += vaart; vaart *= 0.94; } teken(); if (!pak && Math.abs(vaart) > 0.0004) vraag(); }; const vraag = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const maat = () => { const b = Math.round(Math.min(900, doek.clientWidth * Math.min(2, window.devicePixelRatio || 1))); if (!b || !klaar) return; doek.width = b; doek.height = Math.round(b * 0.75); K = kolommen(doek.width, doek.height, im.naturalWidth, im.naturalHeight); vraag(); };
  im.onload = () => { klaar = true; maat(); if (!rustig && !pak) { vaart = 0.02; vraag(); } }; im.onerror = fout; im.src = url;
  const kijker = new ResizeObserver(() => { if (doek.isConnected) maat(); else kijker.disconnect(); }); kijker.observe(doek);
  const los = () => { if (pak) { pak = null; vraag(); } };
  doek.addEventListener('pointerdown', (e) => { vaart = 0; doek.setPointerCapture?.(e.pointerId); pak = { x: e.clientX, kijk, t: e.timeStamp }; });
  doek.addEventListener('pointermove', (e) => { if (!pak) return; const nu = pak.kijk - ((e.clientX - pak.x) / (doek.clientWidth || 1)) * BLIK; const dt = Math.max(1, e.timeStamp - pak.t); vaart = Math.max(-0.09, Math.min(0.09, ((nu - kijk) / dt) * 16)); kijk = nu; pak.t = e.timeStamp; vraag(); });
  doek.addEventListener('pointerup', (e) => { if (pak && (rustig || e.timeStamp - pak.t > 90)) vaart = 0; los(); }); doek.addEventListener('pointercancel', () => { vaart = 0; los(); });
  doek.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  doek.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); vaart = 0; kijk += d * 0.17; vraag(); });
}
