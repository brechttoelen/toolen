'use client';

// Een foto uit Street View zonder sleutel van Google. Street View opent in een eigen venster; Toolen kan in de
// pagina van Google niets zetten, maar legt met toestemming van de browser het beeld van dat venster vast.
// In Chrome en Edge blijft een balkje van Toolen bovenop zweven (document picture-in-picture) met de knoppen.
// Eén klik kan niet tegelijk het balkje en het venster openen (de browser staat één venster per klik toe): de
// eerste klik opent het balkje, de knop daarin opent Street View.
// De browser vraagt bij elke foto welk venster hij mag vastleggen. Google snijdt de band met het venster door
// (cross-origin-opener-policy): Toolen kan het daarna niet meer sturen of sluiten, en ziet niet of het nog openstaat.
// Daarom onthoudt Toolen zelf dat het geopend is, en sluit de gebruiker het venster zelf.
import { streetViewUrl, leverTitel } from './leverpunten';

const POP = { w: 1100, h: 760 };
const NAAM = 'toolen-streetview';
const S = { open: false, pip: null, stroom: null, geenBalk: false };
const slaap = (ms) => new Promise((ok) => setTimeout(ok, ms));

export const straatSteun = () => ({
  balk: typeof window !== 'undefined' && 'documentPictureInPicture' in window,
  vast: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia,
});
export const straatOpen = () => S.open;

function openVenster(url) {
  const l = Math.max(0, Math.round((window.screenX || 0) + ((window.outerWidth || POP.w) - POP.w) / 2));
  const t = Math.max(0, Math.round((window.screenY || 0) + 40));
  const win = window.open(url, NAAM, `popup=yes,width=${POP.w},height=${POP.h},left=${l},top=${t}`);
  S.open = !!win;
  return S.open;
}

// Het beeld van het gekozen venster als JPEG. De balk van de browser bovenaan wordt weggesneden als de maat klopt
// met het venster dat Toolen opende.
export async function maakStraatFoto() {
  stopStroom();
  {
    S.stroom = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window' }, audio: false, selfBrowserSurface: 'exclude' });
    S.stroom.getVideoTracks()[0]?.addEventListener('ended', () => { S.stroom = null; });
    await slaap(900); // de keuzelijst van de browser moet weg zijn en het venster weer vooraan
  }
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = S.stroom;
  await video.play();
  await new Promise((ok) => { if (video.requestVideoFrameCallback) { video.requestVideoFrameCallback(() => ok()); setTimeout(ok, 600); } else setTimeout(ok, 350); });
  const w = video.videoWidth; const h = video.videoHeight;
  if (!w || !h) throw new Error('er kwam geen beeld van het venster');
  const binnen = Math.round((POP.h * w) / POP.w); const boven = h - binnen;
  const snij = boven > 0 && boven < h * 0.25 ? boven : 0;
  const c = document.createElement('canvas'); c.width = w; c.height = h - snij;
  c.getContext('2d').drawImage(video, 0, snij, w, h - snij, 0, 0, w, h - snij);
  video.pause(); video.srcObject = null;
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('de foto kon niet gemaakt worden');
  return blob;
}

function stopStroom() { try { S.stroom?.getTracks().forEach((t) => t.stop()); } catch { /* */ } S.stroom = null; }
export function sluitStraat() {
  try { S.pip?.close(); } catch { /* al dicht */ } S.pip = null;
  stopStroom(); S.open = false;
}
export function sluitBalk() { try { S.pip?.close(); } catch { /* */ } S.pip = null; }

function bouwBalk(pip, lp, { onFoto, onFout, onDicht }) {
  const d = pip.document; const url = streetViewUrl(lp);
  d.title = 'Toolen';
  Object.assign(d.body.style, { margin: '0', background: '#101828', color: '#fff', font: '13px/1.3 system-ui, -apple-system, Segoe UI, sans-serif', display: 'flex', alignItems: 'center', gap: '10px', padding: '0 12px', height: '100vh', boxSizing: 'border-box', overflow: 'hidden' });
  const el = (tag, tekst, stijl = {}) => { const x = d.createElement(tag); x.textContent = tekst; Object.assign(x.style, stijl); return x; };
  const naam = el('b', 'Toolen'); const wat = el('span', leverTitel(lp), { color: '#C5CCDA', flex: '1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' });
  const knopStijl = { height: '36px', padding: '0 14px', border: '0', background: '#fff', color: '#101828', font: 'inherit', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' };
  const hoofd = el('button', '', knopStijl); hoofd.type = 'button';
  const dicht = el('button', 'Sluiten', { ...knopStijl, background: 'none', color: '#fff', border: '1px solid #667085', fontWeight: '400' }); dicht.type = 'button';
  const zet = () => { hoofd.textContent = straatOpen() ? 'Maak foto' : 'Open Street View'; hoofd.disabled = false; };
  hoofd.addEventListener('click', async () => {
    if (!straatOpen()) { if (!openVenster(url)) onFout?.('De browser hield het venster tegen. Sta pop-ups toe voor Toolen.'); zet(); return; }
    hoofd.disabled = true; hoofd.textContent = 'Bezig…';
    try { const blob = await maakStraatFoto(); stopStroom(); S.open = false; sluitBalk(); try { window.focus(); } catch { /* */ } onFoto?.(blob); }
    catch (e) { if (e?.name !== 'NotAllowedError') onFout?.(`Geen foto: ${e?.message || e}`); zet(); }
  });
  dicht.addEventListener('click', () => { sluitStraat(); onDicht?.(); });
  pip.addEventListener('pagehide', () => { if (S.pip === pip) S.pip = null; onDicht?.(); });
  d.body.append(naam, wat, hoofd, dicht); zet();
}

// Start vanuit een klik. Geeft terug hoe het verder gaat:
//   'balk'        het zwevende balkje staat open; de knoppen staan daarin
//   'venster'     Street View staat open in een venster; de knop Maak foto staat in Toolen
//   'geblokkeerd' de browser hield het venster tegen
export async function startStraat(lp, handlers = {}) {
  const steun = straatSteun(); stopStroom(); S.open = false;
  if (steun.balk && steun.vast && !S.geenBalk) {
    try {
      sluitBalk();
      const pip = await window.documentPictureInPicture.requestWindow({ width: 460, height: 60 });
      S.pip = pip; bouwBalk(pip, lp, handlers);
      return 'balk';
    } catch { S.geenBalk = true; /* zonder balkje verder: een volgende klik opent het venster meteen */ }
  }
  return openVenster(streetViewUrl(lp)) ? 'venster' : 'geblokkeerd';
}
