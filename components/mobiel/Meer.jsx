'use client';

// Meer: op het beginscherm zetten (een knop, nooit een pop-up), deellinks, naar een computer sturen en afmelden.
// Enkel wat op de gsm goed werkt; schermen voor de computer (opbouwmodus, instellingen, account, volledige versie) niet.
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { centraalAdres } from '@/lib/adres';
import { MetToolen } from '../Huisstijl';
import { Ic } from './iconen';
import { initialen } from './MobielApp';
import { Icoon } from '../maps/iconen';
import './eventdag.css';

// Android/Chrome geeft een installatievraag die we bewaren tot iemand op de knop tikt.
let bewaardeVraag = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); bewaardeVraag = e; });
}

const isIos = () => typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const alGeinstalleerd = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

export default function Meer({ huisstijl, profiel, planId, onDelen }) {
  const [uitleg, setUitleg] = useState(false);
  const [toestel, setToestel] = useState('iphone');
  const [geinstalleerd, setGeinstalleerd] = useState(true);
  const [melding, setMelding] = useState('');

  useEffect(() => {
    setGeinstalleerd(alGeinstalleerd());
    setToestel(isIos() ? 'iphone' : 'android');
    const klaar = () => setGeinstalleerd(true);
    window.addEventListener('appinstalled', klaar);
    return () => window.removeEventListener('appinstalled', klaar);
  }, []);

  const installeer = async () => {
    if (bewaardeVraag) {
      bewaardeVraag.prompt();
      const k = await bewaardeVraag.userChoice.catch(() => null);
      bewaardeVraag = null;
      if (k?.outcome === 'accepted') setGeinstalleerd(true);
      return;
    }
    setUitleg(true);
  };
  const naarComputer = async () => {
    const url = `${location.origin}/maps${planId ? `/${planId}` : ''}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Toolen Maps', text: 'Open op een computer', url }); return; }
      await navigator.clipboard.writeText(url); setMelding('Link gekopieerd. Plak hem in een mail aan jezelf.');
    } catch { /* geannuleerd */ }
  };
  const afmelden = async () => { await supabaseBrowser().auth.signOut(); location.href = centraalAdres('/login'); };

  if (uitleg) {
    return (
      <>
        <header className="mb-kop terug"><button type="button" className="mb-terug" aria-label="Terug" onClick={() => setUitleg(false)}><Ic.terug /></button><h1>Op je beginscherm</h1></header>
        <main className="mb-inhoud">
          <div className="mb-pad" style={{ paddingTop: 24 }}>
            <div className="mb-segment" role="group" aria-label="Toestel">
              <button type="button" className={toestel === 'iphone' ? 'aan' : ''} onClick={() => setToestel('iphone')}>iPhone</button>
              <button type="button" className={toestel === 'android' ? 'aan' : ''} onClick={() => setToestel('android')}>Android</button>
            </div>
            {toestel === 'iphone' ? (
              <ol className="mb-stappen">
                <li><span>Open deze pagina in Safari.</span></li>
                <li><span>Tik onderaan op Deel (het vierkant met de pijl omhoog).</span></li>
                <li><span>Kies Zet op beginscherm en tik op Voeg toe.</span></li>
                <li><span>Open Toolen voortaan via het icoon.</span></li>
              </ol>
            ) : (
              <ol className="mb-stappen">
                <li><span>Open deze pagina in Chrome.</span></li>
                <li><span>Tik rechtsboven op de drie puntjes.</span></li>
                <li><span>Kies App installeren of Toevoegen aan startscherm.</span></li>
                <li><span>Open Toolen voortaan via het icoon.</span></li>
              </ol>
            )}
            <button type="button" className="mb-knop vol" onClick={() => setUitleg(false)}>Klaar</button>
          </div>
        </main>
      </>
    );
  }

  const rij = (ic, titel, sub, klik, accent = false) => (
    <button type="button" className="ed-meer-rij" onClick={klik}>
      <span className={`b${accent ? ' accent' : ''}`}><Icoon naam={ic} maat={22} /></span>
      <span className="t"><b>{titel}</b>{sub && <small>{sub}</small>}</span>
      <span className="p" aria-hidden="true"><Icoon naam="chevronrechts" maat={14} /></span>
    </button>
  );
  return (
    <div className="ed">
      <main className="ed-romp">
        <h1 className="ed-h1" style={{ marginTop: 0 }}>Meer</h1>
        {melding && <div className="ed-let klein" role="status">{melding}</div>}
        <section className="ed-kaart dun">
          {!geinstalleerd && rij('beginscherm', 'Zet Toolen op je beginscherm', 'Opent als app, ook zonder bereik', installeer, true)}
          {planId && (profiel?.role === 'admin' || profiel?.role === 'editor') && rij('link', 'Deellinks', 'Van het laatst geopende plan', onDelen)}
          {rij('laptop', 'Open op een computer', 'Stuur de link naar jezelf', naarComputer)}
        </section>
        <section className="ed-kaart dun">
          <div className="ed-meer-rij stil">
            <span className="b ik">{profiel ? initialen(profiel) : ''}</span>
            <span className="t"><b>{profiel?.display_name || 'Aangemeld'}</b>{profiel?.email && <small>{profiel.email}</small>}</span>
          </div>
          <button type="button" className="ed-meer-rij" onClick={afmelden}><span className="t"><b style={{ fontWeight: 400, color: 'var(--ed-zacht)' }}>Afmelden</b></span></button>
        </section>
        {huisstijl && <div className="mb-voet"><MetToolen huisstijl={huisstijl} /></div>}
      </main>
    </div>
  );
}
