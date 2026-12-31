'use client';

// Eén kaart in verschillende formaten tegelijk: A4, 16:9, 4:5, 1:1 en meer.
import Info from '../maps/info';
import { Schakelaar } from '../maps/paneelstijl';
import { Schuif, Segment } from './velden';
import { FORMAATLIJST, formaatInst, formaatKeuze, perFormaat } from './formaatblad';
import { useRij } from './exportrij';
import { beeldBestand, bestandsnaam, drukBestand } from './uitvoer';

export default function Formaten({ inst, alles, scene, naam, planNaam, lees, bezig, setBezig, setFout, puntenVan, onZet }) {
  const { start, tekenaar, klaar } = useRij({ alles, setBezig, setFout }); const K = formaatKeuze(inst); const zet = (v) => onZet({ ...K, ...v }); const gekozen = FORMAATLIJST.filter((f) => K.aan.includes(f.id)); const x = K.dubbel ? 2 : 1;
  const alle = () => {
    const { punten, vrij } = puntenVan(K.vul); if (!punten.length) { setFout('Er staat nog niets op de kaart om mee te vullen.'); return; }
    start(gekozen.map((f) => { const p = perFormaat(K, f); const q = formaatInst(inst, f, { punten, vrij, vakken: scene?.vakken, groot: p.groot, legende: p.legende, schaal: p.schaal }); const n = bestandsnaam(planNaam, naam, f.naam.replace(':', 'x')); return { id: f.id, naam: f.naam, inst: q.inst, maak: (s, stap) => (f.mm ? drukBestand(s, inst.druk, n, stap, q.maal) : beeldBestand(s, f.px.map((v) => v * x), n)) }; }), bestandsnaam(planNaam, naam, 'formaten'));
  };
  return (
    <>
      <p className="fm-sub">Formaten <Info>Maakt je kaart in één keer in alle gekozen formaten. Elk formaat krijgt een eigen uitsnede, zodat het blad mooi gevuld is. Papier wordt een PDF met je drukinstellingen, de andere worden een afbeelding (PNG). Je krijgt alles samen in één zip-bestand.</Info></p>
      <fieldset disabled={lees}>
        {FORMAATLIJST.map((f) => { const aan = K.aan.includes(f.id); const p = perFormaat(K, f); const w = (v) => zet({ per: { ...K.per, [f.id]: { ...(K.per[f.id] || {}), ...v } } }); return <div key={f.id}><Schakelaar label={f.naam} sub={f.px ? `${f.sub}, ${f.px[0] * x} × ${f.px[1] * x}` : f.sub} aan={aan} onWissel={(v) => zet({ aan: v ? [...K.aan, f.id] : K.aan.filter((q) => q !== f.id) })} />{aan && <details className="ek-items"><summary>{f.naam} instellen</summary><Schuif label="Iconen en tekst" min={80} max={300} stap={10} waarde={p.groot} onZet={(v) => w({ groot: v })} />{inst.legende.aan && <Schakelaar label="Legende" aan={p.legende} onWissel={(v) => w({ legende: v })} />}{(inst.noord.aan || inst.schaalbalk.aan) && <Schakelaar label="Noordpijl en schaal" aan={p.schaal} onWissel={(v) => w({ schaal: v })} />}</details>}</div>; })}
        <p className="fm-sub">Vullen met</p><Segment label="Vullen met" waarde={K.vul} opties={[['alles', 'Alles'], ['parcours', 'Parcours'], ['blad', 'Huidig blad']]} onZet={(v) => zet({ vul: v })} /><Schakelaar label="Extra scherp" sub="Afbeeldingen op dubbele grootte" aan={K.dubbel} onWissel={(v) => zet({ dubbel: v })} />
      </fieldset>
      <button type="button" className="fm-knop zwart vol" disabled={!!bezig || !gekozen.length} onClick={alle}>{gekozen.length === 1 ? 'Exporteer 1 formaat' : `Exporteer ${gekozen.length} formaten`}</button>{klaar && !bezig && <p className="fm-sub" role="status">{klaar}</p>}{tekenaar}
    </>
  );
}
