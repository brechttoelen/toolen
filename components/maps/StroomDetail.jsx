'use client';

import Blok from './blok';
import Info from './info';
import { Rij, Samenvatting } from './paneelstijl';
import UitgangenLijst from './UitgangenLijst';
import { StroomSectie } from './Eigenschappen';
import { stroomVan, uitgangenBezetting, uitgangVoorKind, isMonoKnoop } from './stroom';
import { getal } from './geo';

// Rechterpaneel in de werkruimte Stroom: belasting, fasen en vrije uitgangen van het gekozen item,
// daaronder de gewone elektriciteitsvelden (rol, voeding, kW, kabel).
export default function StroomDetail({ item, el, stroom, items, elementenMap, vast, schrijven, onZet, onKabel, onKiesItem }) {
  const knoop = stroom?.knopen?.get(item.id) || null;
  // Hoofdgroep van een twin: het opgetelde vermogen en de uitgangen die daarbij horen.
  const s = knoop?.twin ? knoop.s : stroomVan(item, el);
  const deel = stroom ? [...stroom.knopen.values()].filter((k) => k.item.id === item.id) : [];
  const meld = (stroom?.meldingen || []).filter((m) => m.id === item.id);
  const kinderen = knoop?.kinderen || [];
  const fasen = knoop?.ampereFase;
  const max = s.rol === 'kast' ? Number(s.ampere) || 0 : s.rol === 'bron' && s.kva ? (Number(s.kva) * 1000) / (Math.sqrt(3) * 400) : 0;
  const vals = fasen ? [fasen.L1, fasen.L2, fasen.L3] : [0, 0, 0];
  const hoog = Math.max(...vals); const laag = Math.min(...vals);
  // Een mono kast (stekkerdoos, invoer op een mono-stekker) heeft maar één fase: niets te verdelen.
  const mono = s.rol === 'kast' && isMonoKnoop(s);
  const ongelijk = !mono && hoog > 0 && (hoog - laag) / hoog > 0.4;
  const vol = ['L1', 'L2', 'L3'][vals.indexOf(hoog)]; const leeg = ['L1', 'L2', 'L3'][vals.indexOf(laag)];
  const bezetting = knoop && (s.rol === 'kast' || s.rol === 'bron') ? knoop.bezetting ?? uitgangenBezetting(s.uitgangen, knoop) : null;
  const voedingKnoop = (k) => (k.s.voeding ? stroom?.knopen?.get(k.s.voeding) : null);
  // Op welke uitgang van zijn voeding een aansluiting hangt (voor de lijst van verbruikers en per aansluiting).
  const uitgangVan = (k) => { const v = voedingKnoop(k); return v ? uitgangVoorKind(v.bezetting, k.id) : null; };
  const aantalTekst = `${kinderen.length} aangesloten`;
  return (
    <div className="fm-paneel-inhoud">
      {s.rol === 'bron' && <Samenvatting groot={knoop?.procent != null ? `${Math.round(knoop.procent)} % belast` : 'Belasting onbekend'} klein={`${getal(knoop?.belast || 0, 1)} kW van ${getal(knoop?.capaciteit || 0, 0)} kW · ${aantalTekst}`} />}
      {s.rol === 'kast' && <Samenvatting groot={`Hoogste fase ${Math.round(hoog)} A`} klein={[s.ampere ? `van ${s.ampere} A` : 'ingang onbekend', aantalTekst, `${getal(knoop?.kw || 0, 1)} kW`].join(' · ')} />}
      {(s.rol === 'kast' || s.rol === 'bron') && fasen && (
        <Blok titel="Fasen" vast>
          <div className="fm-fasen">
            {(mono ? [s.fase && s.fase !== '3F' ? s.fase : 'L1'] : ['L1', 'L2', 'L3']).map((f) => <div key={f} className="fm-fase"><span>{f}</span><div className="balk"><div style={{ width: `${max ? Math.min(100, (fasen[f] / max) * 100) : 0}%`, background: max && fasen[f] > max ? '#B91C1C' : 'var(--fm-zwart)' }} /></div><b>{Math.round(fasen[f])} A</b></div>)}
          </div>
          {ongelijk && <div className="fm-waarsch">Fasen ongelijk: zet een verbruiker van {vol} op {leeg}.<Info>De belasting op de drie fasen verschilt meer dan 40 %. Verdeel de verbruikers zodat elke fase ongeveer evenveel trekt.</Info></div>}
        </Blok>
      )}
      {s.rol === 'kast' && knoop && (() => { const v = voedingKnoop(knoop); const u = uitgangVan(knoop); return (
        <Blok titel={s.invoer ? 'Kabel van buiten' : 'Gevoed door'} vast>
          {v ? <Rij label={v.naam} sub={[s.ingang, u ? `op ${u}` : ''].filter(Boolean).join(' · ') || null} onKlik={() => onKiesItem(v.item.id)} /> : <div className="fm-waarsch">Niet aangesloten</div>}
        </Blok>
      ); })()}
      {s.rol === 'verbruiker' && deel.length > 0 && (
        <Blok titel="Aansluiting" vast>
          {deel.map((k) => { const v = voedingKnoop(k); const u = uitgangVan(k); return (
            <Rij key={k.id} label={deel.length > 1 ? k.naam.split(' · ').slice(1).join(' · ') || k.naam : `${k.s.kw || '?'} kW · ${k.s.fase === '3F' ? '3 fasen' : k.s.fase}${k.s.ampere ? ` · ${k.s.ampere} A` : ''}`}
              sub={v ? `${v.naam}${u ? ` · op ${u}` : ''}` : null} waarde={v ? null : 'Niet aangesloten'} onKlik={v ? () => onKiesItem(v.item.id) : null} />
          ); })}
        </Blok>
      )}
      {kinderen.length > 0 && (s.rol === 'kast' || s.rol === 'bron') && (
        <Blok titel="Hierop aangesloten" teller={kinderen.length}>
          {kinderen.map((k) => { const u = bezetting ? uitgangVoorKind(bezetting, k.id) : null; return (
            <Rij key={k.id} label={k.naam} sub={u ? `op ${u}` : bezetting ? 'geen vrije uitgang' : null} waarde={[k.s.kw ? `${k.s.kw} kW` : '', k.s.fase && k.s.fase !== '3F' ? k.s.fase : ''].filter(Boolean).join(' · ')} onKlik={() => onKiesItem(k.item.id)} />
          ); })}
        </Blok>
      )}
      {bezetting && (
        <Blok titel="Uitgangen" open={false} samen={`${bezetting.reduce((t, u) => t + (u.vrij || 0), 0)} vrij`} info={[s.uitgangenStandaard ? `Standaard voor ${s.kva} kVA.` : '', s.ingang ? `Ingang ${s.ingang}${s.ampere ? ` · ${s.ampere} A` : ''}.` : '', s.afzekering ? `Afzekering: ${s.afzekering}.` : ''].filter(Boolean).join(' ') || null}>
          {bezetting.map((u, i) => <Rij key={`${u.type}-${i}`} label={`${u.naam ? `${u.naam} · ` : ''}${u.aantal} × ${u.type}`} sub={[u.net === '3x230' ? '3 × 230 V zonder N' : '', u.doorlus ? 'doorlus' : ''].filter(Boolean).join(' · ') || null} waarde={`${u.bezet ? `${u.bezet} bezet · ` : ''}${u.vrij} vrij`} />)}
        </Blok>
      )}
      {!bezetting && s.rol === 'kast' && schrijven && <Blok titel="Uitgangen" vast info="Vul de uitgangen van de kast in (bv. 2 × CEE 32A 3F) om vrije uitgangen te zien." />}
      {meld.length > 0 && (
        <Blok titel="Meldingen" teller={meld.length} vast>
          {meld.map((m, i) => <div key={i} className={`fm-meldrij ${m.soort || 'let'}`}>{m.tekst}</div>)}
        </Blok>
      )}
      <StroomSectie item={item} el={el} items={items} elementenMap={elementenMap} ro={!schrijven} isLijn={item.geometrie?.type === 'LineString'} onZet={onZet} onKabel={onKabel} vast={vast} open />
      {(s.rol === 'kast' || s.rol === 'bron') && schrijven && (
        <div className="fm-sectie">
          <UitgangenVeld waarde={s.uitgangen || []} standaard={s.uitgangenStandaard} rol={s.rol} onZet={(l) => onZet({ uitgangen: l })} />
        </div>
      )}
    </div>
  );
}

function UitgangenVeld({ waarde, onZet, standaard = false, rol = 'kast' }) {
  return <UitgangenLijst waarde={waarde} onZet={onZet} titel={`Uitgangen van de ${rol === 'bron' ? 'bron' : 'kast'}`} uitleg={standaard ? 'Standaard volgens het vermogen; pas aan als deze stroomgroep andere stopcontacten heeft.' : null} />;
}
