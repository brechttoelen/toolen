'use client';

// Toolen Maps op de gsm: eerst kijken, een paar dingen doen ter plaatse.
// Vier tabbladen: Plannen, Kaart, Meldingen, Meer. Het gekozen plan blijft bewaard op dit toestel.
import { useCallback, useEffect, useRef, useState } from 'react';
import '../maps/maps.css';
import './mobiel.css';
import { wieBenIk } from '../maps/db';
import { Icoon } from '../maps/iconen';
import Start from './Start';
import Kaart from './Kaart';
import Todo from './Todo';
import Vandaag from './Vandaag';
import Meer from './Meer';
import './eventdag.css';

// Met de projectfiche (planning) opent de app op de Eventdag: wat er vandaag op het terrein gebeurt.
const TABS_FICHE = [['vandaag', 'Vandaag', 'kalender'], ['kaart', 'Kaart', 'kaartblad'], ['todo', 'To-do', 'vink'], ['plannen', 'Events', 'plan'], ['meer', 'Meer', 'meer']];
const TABS = [['plannen', 'Plannen', 'plan'], ['kaart', 'Kaart', 'kaartblad'], ['todo', 'To-do', 'vink'], ['meer', 'Meer', 'meer']];
const PLAN_SLEUTEL = 'fm-mob-plan';
const lees = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const zet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* */ } };

export const initialen = (p) => {
  const n = String(p?.display_name || p?.naam || p?.email || '?').replace(/@.*/, '').trim();
  const d = n.split(/[\s._-]+/).filter(Boolean);
  return ((d[0]?.[0] || '?') + (d[1]?.[0] || '')).toUpperCase();
};

const DAG_SLEUTEL = 'fm-mob-dag';
const WAAR = 'fm-mob-waar'; // { tab, sub, plan }: waar je was, om daar weer te openen

/** @param {{ huisstijl?: any, modules?: string[] }} props */
export default function MobielApp({ huisstijl = null, modules = [] }) {
  const fiche = modules.includes('fiche');
  const tabs = fiche ? TABS_FICHE : TABS;
  const eerste = tabs[0][0];
  const [tab, setTab] = useState(eerste);
  const [sub, setSub] = useState(null); // scherm binnen een tabblad, bv. 'taak:t:…' of 'machines'
  const pos = useRef({ tab: eerste, sub: null });
  const diepte = useRef(0); // hoeveel stappen we zelf in de geschiedenis zetten (voor de terugknoppen in de app)
  const [dag, setDagSt] = useState(null); // sleutel van de dag in de Eventdag
  const [kaartDag, setKaartDag] = useState(null); // dag op de kaart: standaard alle dagen
  const setDag = useCallback((k) => { setDagSt(k); zet(DAG_SLEUTEL, k); }, []);
  const [planId, setPlanId] = useState(null);
  const [doel, setDoel] = useState(null); // { punt } of { item } om naartoe te gaan op de kaart
  const [profiel, setProfiel] = useState(null);
  const [aantalOpen, setAantalOpen] = useState(0);

  // De app volgt altijd het zichtbare deel van het scherm (visualViewport): ook als Safari de pagina ingezoomd
  // of verschoven heeft, als de werkbalk van Safari in beeld schuift of als het toetsenbord open staat.
  // Zo valt er nooit iets buiten beeld. Knijpen zoomt de kaart, niet de app; staat de pagina toch ingezoomd,
  // dan mag knijpen wel, zodat je weer kan uitzoomen.
  const schilRef = useRef(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const ingezoomd = () => !!vv && vv.scale > 1.02;
    const pas = () => {
      const el = schilRef.current; if (!el || !vv) return;
      el.style.left = `${vv.offsetLeft}px`; el.style.top = `${vv.offsetTop}px`;
      // Toetsenbord open (het zichtbare deel is veel lager dan normaal): de onderbalk verbergen, anders schuift ze mee omhoog.
      const h = vv.height * vv.scale; hoogst = Math.max(hoogst, h);
      const toets = h < hoogst - 140;
      el.classList.toggle('toets', toets);
      // Op het beginscherm van een iPhone (statusbalk black-translucent) is visualViewport precies de statusbalk
      // te kort: de app begint bovenaan het scherm, dus bleef onderaan een grijze strook. Daar is er geen
      // werkbalk van Safari en vult de app het hele scherm; zonder toetsenbord en zoom nemen we die hoogte.
      const scherm = window.innerWidth > window.innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      const hoog = beginscherm && !toets && !ingezoomd() ? Math.max(vv.height, scherm) : vv.height;
      el.style.width = `${vv.width}px`; el.style.height = `${hoog}px`; el.style.right = 'auto'; el.style.bottom = 'auto';
    };
    let hoogst = 0;
    // Enkel iOS kent navigator.standalone; op Android klopt visualViewport wel (en telt screen de systeembalken mee).
    const beginscherm = window.navigator.standalone === true;
    // Ingezoomd blijven hangen (bv. na een tik in een veld): de schaal terugzetten via de viewport-instelling.
    const herstel = () => {
      if (!ingezoomd() || document.activeElement?.matches?.('input, textarea, select')) return;
      const meta = document.querySelector('meta[name="viewport"]'); if (!meta) return;
      const c = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
      meta.setAttribute('content', `${c}, shrink-to-fit=no`); requestAnimationFrame(() => meta.setAttribute('content', c));
    };
    const stop = (e) => { if (!ingezoomd()) e.preventDefault(); };
    const tweeVingers = (e) => { if (!ingezoomd() && e.touches && e.touches.length > 1 && !e.target.closest?.('.maplibregl-canvas-container, .fm-deel-binnen, canvas')) e.preventDefault(); };
    pas(); herstel();
    vv?.addEventListener('resize', pas); vv?.addEventListener('scroll', pas);
    document.addEventListener('focusout', herstel);
    document.addEventListener('gesturestart', stop, { passive: false });
    document.addEventListener('gesturechange', stop, { passive: false });
    document.addEventListener('touchmove', tweeVingers, { passive: false });
    return () => {
      vv?.removeEventListener('resize', pas); vv?.removeEventListener('scroll', pas);
      document.removeEventListener('focusout', herstel);
      document.removeEventListener('gesturestart', stop); document.removeEventListener('gesturechange', stop); document.removeEventListener('touchmove', tweeVingers);
    };
  }, []);

  useEffect(() => {
    const plan = lees(PLAN_SLEUTEL);
    setPlanId(plan);
    setDagSt(lees(DAG_SLEUTEL));
    // Weer openen waar je was: tabblad en scherm (een scherm enkel als het event hetzelfde is).
    let w = null; try { w = JSON.parse(lees(WAAR) || 'null'); } catch { /* */ }
    const startTab = w && tabs.some(([k]) => k === w.tab) ? w.tab : eerste;
    const startSub = w && w.plan === plan && startTab === w.tab ? w.sub || null : null;
    pos.current = { tab: startTab, sub: startSub };
    setTab(startTab); setSub(startSub);
    try { sessionStorage.removeItem('fm-volledig'); } catch { /* */ }
    wieBenIk().then((p) => { setProfiel(p); try { if (p) localStorage.setItem('fm-mob-ik', JSON.stringify(p)); } catch { /* */ } }).catch(() => {
      try { setProfiel(JSON.parse(lees('fm-mob-ik') || 'null')); } catch { /* */ }
    });
    // Service worker: app en kaarttegels offline (dezelfde als de opbouwmodus).
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/maps-sw.js', { scope: '/maps/' }).catch(() => {});
    // Terugknop van de gsm: één scherm terug (taak → dagblad, tabblad → vorig tabblad).
    const terug = (e) => {
      const t = e.state?.mbTab; if (!t) return;
      const s2 = e.state?.sub || null;
      diepte.current = Math.max(0, diepte.current - 1);
      pos.current = { tab: t, sub: s2 }; setTab(t); setSub(s2);
    };
    window.addEventListener('popstate', terug);
    // Een bewaard scherm opent bovenop zijn tabblad, zodat terug naar het tabblad gaat en niet uit de app.
    history.replaceState({ mbTab: startTab, sub: null }, '');
    if (startSub) { history.pushState({ mbTab: startTab, sub: startSub }, ''); diepte.current = 1; }
    return () => window.removeEventListener('popstate', terug);
  }, []);

  const naar = useCallback((t, s = null) => {
    const p = pos.current;
    if (p.tab === t && p.sub === s) return;
    if (t === 'kaart' && p.tab !== 'kaart') setKaartDag(null);
    pos.current = { tab: t, sub: s };
    history.pushState({ mbTab: t, sub: s }, ''); diepte.current += 1;
    setTab(t); setSub(s);
  }, []);
  // Terugknoppen in de app: zoals de terugknop van de gsm, of naar het begin van het tabblad als er niets achter zit.
  const terugInApp = useCallback(() => { if (diepte.current > 0) history.back(); else naar(pos.current.tab, null); }, [naar]);
  // Tik op een tabblad: naar dat tabblad; op het actieve tabblad terug naar zijn begin, en daar naar boven.
  const tikTab = useCallback((k) => {
    const p = pos.current;
    if (p.tab === k && !p.sub) { window.dispatchEvent(new Event('mb-boven')); return; }
    naar(k, null);
  }, [naar]);
  // Onthouden waar je was.
  useEffect(() => { zet(WAAR, JSON.stringify({ tab, sub, plan: planId })); }, [tab, sub, planId]);
  const openPlan = useCallback((id, d = null) => {
    setPlanId((oud) => { if (oud !== id) setDag(null); return id; }); zet(PLAN_SLEUTEL, id); setDoel(d); naar(fiche && !d ? 'vandaag' : 'kaart');
  }, [naar, fiche, setDag]);
  // Ander event kiezen in de Eventdag of To-do: op hetzelfde tabblad blijven.
  const kiesPlan = useCallback((id) => { setPlanId((oud) => { if (oud !== id) setDag(null); return id; }); zet(PLAN_SLEUTEL, id); if (pos.current.sub) { pos.current = { ...pos.current, sub: null }; history.replaceState({ mbTab: pos.current.tab, sub: null }, ''); setSub(null); } }, [setDag]);
  // Vanuit de Eventdag of een to-do naar de kaart: op die dag, en eventueel ingezoomd op items of een plek.
  // Standaard alle dagen; enkel vanuit een taak of plaats (met items) de stand van die dag.
  const naarKaart = useCallback((k, d = null) => { naar('kaart'); setKaartDag(d?.ids?.length && k ? k : null); setDoel(d ? { ...d, t: Date.now() } : null); }, [naar]);

  return (
    <div className="mb" ref={schilRef}>
      {tab === 'vandaag' && <Vandaag planId={planId} profiel={profiel} dag={dag} onDag={setDag} onPlan={kiesPlan} onKaart={naarKaart} onNaarTodo={() => naar('todo')} sub={sub} onSub={(x) => naar('vandaag', x)} onTerug={terugInApp} />}
      {tab === 'plannen' && <Start huisstijl={huisstijl} profiel={profiel} planId={planId} onPlan={openPlan} onMeer={() => naar('meer')} />}
      {tab === 'kaart' && <Kaart planId={planId} profiel={profiel} doel={doel} onKiesPlan={fiche ? terugInApp : () => naar('plannen')} dag={fiche ? kaartDag : null} onDag={fiche ? setKaartDag : undefined} />}
      {tab === 'todo' && <Todo planId={planId} profiel={profiel} onPlan={kiesPlan} onKaart={naarKaart} onAantal={setAantalOpen} sub={sub} onSub={(x) => naar('todo', x)} onTerug={terugInApp} />}
      {tab === 'meer' && <Meer huisstijl={huisstijl} profiel={profiel} planId={planId} onDelen={() => openPlan(planId, { paneel: 'delen' })} />}
      <nav className="mb-tab hub" aria-label="Hoofdmenu" style={{ '--n': tabs.length }}>
        {tabs.map(([k, n, ic]) => (
          <button key={k} type="button" className={tab === k ? 'aan' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => tikTab(k)}>
            <Icoon naam={ic} maat={24} />{n}{k === 'todo' && aantalOpen > 0 && <span className="tel">{aantalOpen > 99 ? '99+' : aantalOpen}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}
