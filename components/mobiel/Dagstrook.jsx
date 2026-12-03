'use client';

// Dagstrook zoals in Plandesk: tegels met weekdag, datum en een balkje in de kleur van de fase.
import { useEffect, useRef } from 'react';
import { isoDag, FASE_NAAM, label as dagLabel } from '../fiche/dagen';

const KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const FASE_KLEUR = { opbouw: '#e8c9a8', wedstrijd: '#d94b06', afbraak: '#c9c9c9' };

export default function Dagstrook({ opties, k, plan, onDag }) {
  const ref = useRef(null);
  const vandaag = isoDag(new Date());
  useEffect(() => { const el = ref.current?.querySelector('[aria-current="date"]'); el?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [k]);
  return (
    <div className="ed-strook" ref={ref} role="tablist" aria-label="Dagen">
      {opties.map((o) => {
        const d = o.datum ? new Date(o.datum) : null;
        const aan = o.k === k;
        const isVandaag = d && isoDag(d) === vandaag;
        return (
          <button key={o.k} type="button" role="tab" aria-selected={aan} aria-current={aan ? 'date' : undefined} className={aan ? 'aan' : ''} onClick={() => onDag(o.k)} aria-label={`${o.naam}${isVandaag ? ', vandaag' : ''}`}>
            <span className="wd">{d ? KORT[d.getDay()] : FASE_NAAM[o.fase].slice(0, 3).toLowerCase()}</span>
            <span className="nr">{d ? d.getDate() : dagLabel(plan, o.anker, o.dag)}</span>
            <span className="fz" style={{ background: aan && o.fase !== 'wedstrijd' ? '#d94b06' : FASE_KLEUR[o.fase] }} />
            <span className="vd">{isVandaag ? 'vandaag' : o.plus || o.min ? `+${o.plus}${o.min ? ` −${o.min}` : ''}` : ''}</span>
          </button>
        );
      })}
    </div>
  );
}

