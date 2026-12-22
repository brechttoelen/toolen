'use client';

// Waar hangt wat als volledig scherm vanuit de werkplek Branding.
import { createPortal } from 'react-dom';
import BrandingOverzicht from './BrandingOverzicht';
import { Icoon } from './iconen';

export default function WaarHangtScherm({ onSluit, onKiesItem, plan, ...rest }) {
  return createPortal(
    <div className="fm" role="dialog" aria-modal="true" aria-label="Waar hangt wat" style={{ position: 'fixed', inset: 0, zIndex: 2500, background: '#fff', overflow: 'auto' }}>
      <div style={{ padding: '20px 32px 32px', boxSizing: 'border-box' }}>
        <BrandingOverzicht plan={plan} {...rest} onKiesItem={(id) => { onKiesItem(id); onSluit(); }}
          kop={<><button type="button" className="fm-knop" onClick={onSluit} style={{ marginBottom: 10 }}><Icoon naam="chevronlinks" maat={14} /> Terug naar de kaart</button><div style={{ fontSize: 14, color: '#475467' }}>Branding · {plan.naam}</div><h1 style={{ margin: '2px 0 0', fontSize: 28 }}>Waar hangt wat</h1></>} />
      </div>
    </div>,
    document.body,
  );
}
