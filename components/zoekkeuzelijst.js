// Zoeken in elke keuzelijst van de app. Een gewone <select> met meer dan vijf keuzes opent niet de lijst van
// de browser maar een eigen lijst met een zoekveld bovenaan. Kiezen zet de waarde op de select zelf en stuurt
// een change-event, zodat elke onChange (React of niet) gewoon werkt. Uitzetten voor één lijst: data-geen-zoek.
// Gewoon DOM (geen React): de lijst hangt los in <body> en houdt zijn klikken voor zich, zodat een menu of
// venster waar de select in staat niet dichtgaat als je in de lijst klikt.

export const MIN_KEUZES = 6;
export const zoekNorm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Alle woorden van de zoekterm moeten ergens in de tekst staan ("hek 3,5" vindt "Heras hek 3,5 m").
export const zoekPast = (tekst, q) => { const w = zoekNorm(q).trim().split(/\s+/).filter(Boolean); if (!w.length) return true; const t = zoekNorm(tekst); return w.every((x) => t.includes(x)); };

export function keuzesVan(sel) {
  const uit = [];
  const voeg = (o, groep, groepUit) => {
    if (o.tagName !== 'OPTION' || o.hidden || o.style.display === 'none') return;
    const tekst = o.label || o.text || '';
    uit.push({ o, tekst, groep, uit: o.disabled || groepUit, zoek: `${tekst} ${groep}` });
  };
  for (const k of Array.from(sel.children)) {
    if (k.tagName === 'OPTGROUP') { if (k.hidden) continue; for (const o of Array.from(k.children)) voeg(o, k.label || '', k.disabled); } else voeg(k, '', false);
  }
  return uit;
}
const telt = (sel) => typeof HTMLSelectElement !== 'undefined' && sel instanceof HTMLSelectElement && !sel.multiple && !(sel.size > 1) && !sel.disabled
  && !sel.hasAttribute('data-geen-zoek') && keuzesVan(sel).length >= MIN_KEUZES;

let open = null;
const ZOEK_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5l3.6 3.6" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>';

function zetWaarde(sel, o) {
  if (o.selected && sel.selectedIndex === o.index) return;
  const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  d.set.call(sel, o.index);
  sel.dispatchEvent(new Event('input', { bubbles: true }));
  sel.dispatchEvent(new Event('change', { bubbles: true }));
}

function sluit(focus) {
  if (!open) return;
  const o = open; open = null;
  clearInterval(o.wacht);
  window.removeEventListener('keydown', o.toets, true);
  document.removeEventListener('pointerdown', o.buiten, true);
  window.removeEventListener('scroll', o.schuif, true);
  window.removeEventListener('resize', o.plaats);
  o.root.remove();
  if (focus && o.sel.isConnected) o.sel.focus({ preventScroll: true });
}

function openen(sel, q, aanraak) {
  sluit(false);
  const root = document.createElement('div');
  root.className = 'tz-zoeklijst';
  root.setAttribute('data-zoeklijst', '');
  const kop = document.createElement('label'); kop.className = 'tz-zoeklijst-zoek'; kop.innerHTML = ZOEK_SVG;
  const input = document.createElement('input');
  input.type = 'text'; input.placeholder = 'Zoeken'; input.autocomplete = 'off'; input.spellcheck = false;
  input.setAttribute('aria-label', `Zoeken in ${sel.getAttribute('aria-label') || 'de lijst'}`);
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'true');
  input.value = q || '';
  kop.appendChild(input);
  const lijst = document.createElement('div'); lijst.className = 'tz-zoeklijst-lijst'; lijst.setAttribute('role', 'listbox');
  root.append(kop, lijst);
  const fs = parseFloat(getComputedStyle(sel).fontSize) || 13;
  root.style.fontSize = `${Math.min(15, Math.max(12.5, fs))}px`;
  if (aanraak) input.style.fontSize = '16px'; // anders zoomt iOS in
  document.body.appendChild(root);

  const st = { sel, root, input, lijst, keuzes: keuzesVan(sel), zicht: [], i: 0 };
  const teken = () => {
    st.zicht = st.keuzes.filter((k) => zoekPast(k.zoek, input.value));
    if (st.i >= st.zicht.length || st.zicht[st.i]?.uit) st.i = st.zicht.findIndex((k) => !k.uit);
    lijst.textContent = '';
    let groep = null;
    st.zicht.forEach((k, n) => {
      if (k.groep && k.groep !== groep) { const g = document.createElement('div'); g.className = 'tz-zoeklijst-kop'; g.textContent = k.groep; lijst.appendChild(g); }
      groep = k.groep;
      const r = document.createElement('div');
      r.className = `tz-zoeklijst-rij${k.groep ? ' ingesprongen' : ''}${k.uit ? ' uit' : ''}${k.o.selected ? ' gekozen' : ''}${n === st.i ? ' actief' : ''}`;
      r.setAttribute('role', 'option'); r.setAttribute('aria-selected', k.o.selected ? 'true' : 'false');
      if (k.uit) r.setAttribute('aria-disabled', 'true');
      r.dataset.n = String(n);
      r.textContent = k.tekst || ' ';
      lijst.appendChild(r);
    });
    if (!st.zicht.length) { const g = document.createElement('div'); g.className = 'tz-zoeklijst-niets'; g.textContent = 'Niets gevonden'; lijst.appendChild(g); }
  };
  const actief = (n, scroll) => {
    st.i = n;
    for (const r of lijst.querySelectorAll('.tz-zoeklijst-rij')) r.classList.toggle('actief', Number(r.dataset.n) === n);
    if (scroll) lijst.querySelector(`.tz-zoeklijst-rij[data-n="${n}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const stap = (d) => {
    if (!st.zicht.length) return;
    let n = st.i;
    for (let t = 0; t < st.zicht.length; t++) { n = Math.max(0, Math.min(st.zicht.length - 1, n + d)); if (!st.zicht[n].uit) break; if (n === 0 || n === st.zicht.length - 1) break; }
    if (!st.zicht[n].uit) actief(n, true);
  };
  const kies = (k) => { if (!k || k.uit) return; sluit(true); zetWaarde(sel, k.o); };

  st.plaats = () => {
    if (!sel.isConnected) { sluit(false); return; }
    const r = sel.getBoundingClientRect();
    if (!r.width && !r.height) { sluit(false); return; }
    const vw = window.innerWidth; const vh = window.innerHeight;
    const w = Math.min(Math.max(r.width, 240), 440, vw - 16);
    root.style.width = `${w}px`;
    root.style.left = `${Math.min(Math.max(8, r.left), vw - w - 8)}px`;
    const onder = vh - r.bottom - 10; const boven = r.top - 10;
    if (onder >= 240 || onder >= boven) { root.style.top = `${r.bottom + 2}px`; root.style.bottom = ''; root.style.maxHeight = `${Math.max(120, Math.min(380, onder))}px`; }
    else { root.style.top = ''; root.style.bottom = `${vh - r.top + 2}px`; root.style.maxHeight = `${Math.max(120, Math.min(380, boven))}px`; }
  };
  st.schuif = (e) => { if (e.target instanceof Node && root.contains(e.target)) return; st.plaats(); };
  st.buiten = (e) => { if (e.target instanceof Node && root.contains(e.target)) return; if (e.target instanceof Element && e.target.closest('select') === sel) return; sluit(false); };
  st.toets = (e) => {
    const inLijst = e.target === input || (e.target instanceof Node && root.contains(e.target));
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sluit(true); return; }
    if (!inLijst) return;
    e.stopPropagation(); // geen sneltoetsen van de kaart terwijl je zoekt
    if (e.key === 'ArrowDown') { e.preventDefault(); stap(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); stap(-1); }
    else if (e.key === 'PageDown') { e.preventDefault(); stap(8); }
    else if (e.key === 'PageUp') { e.preventDefault(); stap(-8); }
    else if (e.key === 'Enter') { e.preventDefault(); kies(st.zicht[st.i]); }
    else if (e.key === 'Tab') { sluit(false); }
  };
  // Klikken in de lijst blijven in de lijst: een menu of venster eromheen ziet ze niet als "klik ernaast".
  for (const t of ['mousedown', 'pointerdown', 'touchstart', 'click', 'mouseup', 'pointerup']) root.addEventListener(t, (e) => e.stopPropagation());
  root.addEventListener('mousedown', (e) => { if (e.target !== input) e.preventDefault(); });
  lijst.addEventListener('click', (e) => { const r = e.target instanceof Element && e.target.closest('.tz-zoeklijst-rij'); if (r) kies(st.zicht[Number(r.dataset.n)]); });
  lijst.addEventListener('mousemove', (e) => { const r = e.target instanceof Element && e.target.closest('.tz-zoeklijst-rij'); if (r && !r.classList.contains('uit') && Number(r.dataset.n) !== st.i) actief(Number(r.dataset.n), false); });
  input.addEventListener('input', () => { st.i = 0; teken(); lijst.scrollTop = 0; });

  open = st;
  st.i = st.keuzes.findIndex((k) => k.o.selected && !k.uit);
  if (st.i < 0 || q) st.i = 0;
  teken(); st.plaats();
  if (!q) lijst.querySelector('.tz-zoeklijst-rij.gekozen')?.scrollIntoView({ block: 'center' });
  window.addEventListener('keydown', st.toets, true);
  document.addEventListener('pointerdown', st.buiten, true);
  window.addEventListener('scroll', st.schuif, true);
  window.addEventListener('resize', st.plaats);
  st.wacht = setInterval(() => { if (!sel.isConnected || sel.disabled) sluit(false); }, 400);
  // Op een gsm niet meteen het toetsenbord openen: dat duwt de lijst weg. Tik in het zoekveld om te zoeken.
  if (!aanraak) { input.focus({ preventScroll: true }); const n = input.value.length; input.setSelectionRange(n, n); }
}

let geinstalleerd = false;
export function installeerZoekKeuzelijst() {
  if (geinstalleerd || typeof document === 'undefined') return;
  geinstalleerd = true;
  const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const sel = e.target instanceof Element ? e.target.closest('select') : null;
    if (!sel) return;
    if (open && open.sel === sel) { e.preventDefault(); sluit(true); return; }
    if (!telt(sel)) return;
    e.preventDefault();
    sel.focus({ preventScroll: true });
    openen(sel, '', false);
  }, true);
  // Aanraakscherm: een tik (zonder schuiven) opent de zoeklijst in plaats van de lijst van de telefoon.
  let tik = null;
  document.addEventListener('touchstart', (e) => {
    const sel = e.target instanceof Element ? e.target.closest('select') : null;
    tik = sel && e.touches.length === 1 ? { sel, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { capture: true, passive: true });
  document.addEventListener('touchend', (e) => {
    const t = tik; tik = null;
    if (!t || !e.changedTouches.length) return;
    const p = e.changedTouches[0];
    if (Math.hypot(p.clientX - t.x, p.clientY - t.y) > 10) return;
    if (open && open.sel === t.sel) { e.preventDefault(); sluit(false); return; }
    if (!telt(t.sel)) return;
    e.preventDefault();
    openen(t.sel, '', true);
  }, { capture: true, passive: false });
  document.addEventListener('keydown', (e) => {
    if (open || e.defaultPrevented) return;
    const sel = e.target;
    if (!telt(sel)) return;
    const k = e.key;
    if (k === ' ' || k === 'Enter' || k === 'F4' || ((k === 'ArrowDown' || k === 'ArrowUp') && (e.altKey || mac))) { e.preventDefault(); openen(sel, '', false); }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openen(sel, k, false); }
  }, true);
}
