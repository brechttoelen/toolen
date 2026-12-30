// Bediening met één hand: vensters dichtvegen, en de terugknop van de gsm die één venster sluit in plaats van de hele kaart.
export const GRENS = { start: 9, ver: 90, snel: 0.45 };
// Welke kant gaat een beweging uit? null zolang ze te klein is.
export const kantVan = (dx, dy) => (Math.max(Math.abs(dx), Math.abs(dy)) < GRENS.start ? null : Math.abs(dx) > Math.abs(dy) * 1.3 ? (dx > 0 ? 'rechts' : 'links') : dy > 0 ? 'neer' : 'op');
// Ver genoeg of snel genoeg (mm per ms) om door te gaan. Terugvegen op het einde is een spijtoptant.
export const genoeg = (af, snelheid) => snelheid > -0.1 && (af > GRENS.ver || (af > 28 && snelheid > GRENS.snel));
// Hoeveel vensters liggen er boven de kaart?
export const diepte = (S) => (S.blad ? (S.blad.van ? 2 : 1) : 0) + (S.nav ? 1 : 0) + (S.kies || S.soort || S.vast || S.groep || S.tikplaats ? 1 : 0) + (S.kies && S.groep ? 1 : 0) + (S.expo ? 1 : 0);

// el = wat je vastpakt. mag(kant, doel) = mag deze kant hier? klaar(kant) = wat er dan gebeurt.
export function veeg(el, { mag, klaar, sleep = el }) {
  let v = null; const zet = (x, y, anim) => { sleep.style.transition = anim ? 'transform .18s ease-out' : 'none'; sleep.style.transform = x || y ? `translate3d(${x}px,${y}px,0)` : ''; };
  // Lijsten eerst laten scrollen: naar beneden vegen sluit pas als je bovenaan staat.
  const boven = (d) => { for (let e = d; e && e !== el.parentNode; e = e.parentNode) if (e.scrollTop > 0) return false; return true; };
  const zijwaarts = (d) => { for (let e = d; e && e !== el.parentNode; e = e.parentNode) if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; };
  el.addEventListener('touchstart', (e) => { const t = e.touches[0]; v = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: e.timeStamp, kant: null, af: 0, sn: 0, doel: e.target, rand: t.clientX < 24 } : null; }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!v || v.uit) return; const t = e.touches[0]; const dx = t.clientX - v.x; const dy = t.clientY - v.y;
    if (!v.kant) { const k = kantVan(dx, dy); if (!k) return; const goed = mag(k, v.doel) && (k === 'neer' ? boven(v.doel) : k === 'rechts' ? !v.rand && !zijwaarts(v.doel) : true); if (!goed) { v.uit = true; return; } v.kant = k; }
    if (e.cancelable) e.preventDefault(); const af = v.kant === 'neer' ? dy : v.kant === 'op' ? -dy : dx; const dt = e.timeStamp - (v.lt ?? v.t); if (dt > 0) v.sn = v.sn * 0.4 + ((af - v.af) / dt) * 0.6; v.lt = e.timeStamp; v.af = af;
    const z = Math.max(0, af); if (v.kant === 'neer') zet(0, z); else if (v.kant === 'rechts') zet(z, 0); else zet(0, -Math.min(26, z * 0.3));
  }, { passive: false });
  const los = (e) => {
    if (!v) return; const w = v; v = null; if (!w.kant) return; if (e.cancelable && e.type === 'touchend') e.preventDefault(); const door = e.type === 'touchend' && genoeg(w.af, e.timeStamp - w.lt > 120 ? 0 : w.sn);
    if (!door) { zet(0, 0, true); return; } if (w.kant === 'op') { zet(0, 0, true); klaar('op'); return; }
    zet(w.kant === 'rechts' ? sleep.offsetWidth : 0, w.kant === 'neer' ? sleep.offsetHeight : 0, true); setTimeout(() => { klaar(w.kant); zet(0, 0); }, 170);
  };
  el.addEventListener('touchend', los, { passive: false }); el.addEventListener('touchcancel', los);
}

// Elk venster dat opengaat, krijgt een stap in de geschiedenis. Terug sluit het bovenste. Pas als er niets meer open is, ga je weg.
export function terugknop({ open, sluit, H = window.history, W = window }) {
  let stap = 0; const merk = (n) => ({ ...(H.state || {}), tk: n });
  try { H.replaceState(merk(0), ''); } catch { return () => {}; }
  W.addEventListener('popstate', (e) => { const naar = Number(e.state?.tk) || 0; const terug = naar < stap; stap = naar; if (!terug) return; if (open() > 0) sluit(); else H.go(-(naar + 1)); });
  return () => { const n = open(); while (stap < n) { stap += 1; try { H.pushState(merk(stap), ''); } catch { return; } } };
}
