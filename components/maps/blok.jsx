'use client';

import Info from './info';

// Inklapbare sectie in de centrale paneelstijl (zie paneelstijl.jsx): witte kaart, titel met teller en i, pijltje rechts.
// samen: korte samenvatting rechts op de titelregel, enkel zichtbaar als de sectie dicht is.
// rechts: iets dat altijd rechts staat (bv. een kleine knop Toevoegen).
// Zonder onWissel regelt de browser het open- en dichtklappen zelf (open = beginstand).
// Met onWissel is het blok gestuurd: de inhoud wordt pas gemaakt als het open staat.
// vast: geen open- en dichtklappen (een gewone sectie met titel).
export default function Blok({ titel, open = true, onWissel = null, rechts = null, info = null, teller = null, samen = null, vast = false, children }) {
  const gestuurd = typeof onWissel === 'function';
  const kop = (
    <>
      <span className="t">{titel}{info && <Info>{info}</Info>}{teller != null && teller !== '' && <span className="teller">{teller}</span>}</span>
      {samen != null && samen !== '' && <span className="samen">{samen}</span>}
      {rechts}
    </>
  );
  if (vast) {
    return (
      <section className="fm-blok vast">
        <div className="fm-blok-kop">{kop}</div>
        <div className="fm-blok-inhoud">{children}</div>
      </section>
    );
  }
  return (
    <details className="fm-blok" open={open}
      onToggle={gestuurd ? (e) => { if (e.currentTarget.open !== open) onWissel(e.currentTarget.open); } : undefined}>
      <summary>{kop}</summary>
      {(!gestuurd || open) && <div className="fm-blok-inhoud">{children}</div>}
    </details>
  );
}
