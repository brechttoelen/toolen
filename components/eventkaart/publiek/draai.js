// Een plek ronddraaien met je vinger. Geen 3D op de gsm: enkel vooraf gemaakte beelden, die pas laden als je erom vraagt.
import { dichtsteBeeld, laadVolgorde } from '../beelden';

export function draaibeeld(doek, urls, { fout }) {
  const n = urls.length; const B = new Array(n).fill(null); const c = doek.getContext('2d'); let hoek = 0; let vaart = 0; let raf = 0; let pak = null; let toon = -1; let aangeraakt = false; let mis = 0;
  const rustig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const teken = () => { const k = dichtsteBeeld(n, hoek, (i) => B[i]); if (k < 0 || k === toon) return; const im = B[k]; if (doek.width !== im.naturalWidth || doek.height !== im.naturalHeight) { doek.width = im.naturalWidth; doek.height = im.naturalHeight; } c.drawImage(im, 0, 0); toon = k; };
  const loop = () => { raf = 0; if (!doek.isConnected) return; if (!pak) { hoek += vaart; vaart *= 0.93; } teken(); if (Math.abs(vaart) > 0.02 && !pak) vraag(); }; const vraag = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const rij = laadVolgorde(n);
  const laad = async () => { while (rij.length && doek.isConnected) { const i = rij.shift(); const im = new Image(); im.src = urls[i]; try { await im.decode(); B[i] = im; toon = -1; vraag(); } catch { mis += 1; if (mis === n) fout(); } } };
  // Zodra alles er is, draait het één keer een stukje: dan zie je dat het kan.
  Promise.all([laad(), laad(), laad(), laad()]).then(() => { if (!aangeraakt && !rustig && doek.isConnected) { vaart = n / 90; vraag(); } });
  const los = () => { if (pak) { pak = null; vraag(); } };
  doek.addEventListener('pointerdown', (e) => { aangeraakt = true; vaart = 0; doek.setPointerCapture?.(e.pointerId); pak = { x: e.clientX, hoek, t: e.timeStamp }; });
  // Eén keer over het beeld vegen is ongeveer een halve draai.
  doek.addEventListener('pointermove', (e) => { if (!pak) return; const nu = pak.hoek + ((e.clientX - pak.x) / (doek.clientWidth || 1)) * n * 0.55; const dt = Math.max(1, e.timeStamp - pak.t); vaart = Math.max(-1.2, Math.min(1.2, ((nu - hoek) / dt) * 16)); hoek = nu; pak.t = e.timeStamp; vraag(); });
  doek.addEventListener('pointerup', (e) => { if (pak && (rustig || e.timeStamp - pak.t > 90)) vaart = 0; los(); }); doek.addEventListener('pointercancel', () => { vaart = 0; los(); });
  // Draaien is geen vegen om het venster te sluiten.
  doek.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  doek.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); aangeraakt = true; vaart = 0; hoek += d; vraag(); });
}
