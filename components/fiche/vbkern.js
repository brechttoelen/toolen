// Gedeelde, pure helpers voor de voorbereiding (web en gsm).
import { datumVan } from './dagen';

export const VB_THEMAS_STD = ['Vergunningen', 'Bestellingen', 'Accreditatie', 'Communicatie', 'Mobiliteit', 'Veiligheid', 'Verzekeringen'];
export const vbThemas = (f) => (Array.isArray(f?.plan?.instellingen?.voorbereiding_themas) ? f.plan.instellingen.voorbereiding_themas : VB_THEMAS_STD);
export const VB_STATUS = [['open', 'Te doen'], ['bezig', 'Bezig'], ['wacht', 'Wacht op extern'], ['klaar', 'Klaar']];
export const VB_VELDEN = 'id, titel, info, soort, status, deadline_anker, deadline_dag, wie_persoon_id, wie_persoon_tekst, wie_tekst, team, stappen, wacht_op, wacht_sinds, bijlagen, voorbereiding';
const DAG = 86400000;
export const nul = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const vbStatus = (t) => (t.status === 'bevestigd' ? 'bezig' : t.status || 'open');
export const linkNaam = (u) => { try { const x = new URL(u); const bestand = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || ''); return `${x.hostname.replace(/^www\./, '')}${bestand ? ` · ${bestand}` : ''}`; } catch { return u; } };
export const LINK_RE = /https?:\/\/[^\s<>"]+/g;

// Deadline als datum en aantal dagen vanaf vandaag (negatief = te laat).
export function deadlineVan(f, t) {
  if (t.deadline_dag == null || !t.deadline_anker) return null;
  const d = datumVan(f.plan, t.deadline_anker, t.deadline_dag); if (!d) return { d: null, over: null };
  return { d, over: Math.round((nul(d) - nul(new Date())) / DAG) };
}
export const overTekst = (o) => (o == null ? '' : o === 0 ? 'vandaag' : o === 1 ? 'morgen' : o > 0 ? `over ${o} dagen` : o === -1 ? '1 dag te laat' : `${-o} dagen te laat`);
export const sindsTekst = (s) => { if (!s) return ''; const n = Math.round((nul(new Date()) - nul(s)) / DAG); return n <= 0 ? 'sinds vandaag' : n === 1 ? 'sinds gisteren' : `sinds ${n} dagen`; };

// Deadline-vakken: te laat, deze week, volgende week, later, zonder deadline.
export const VB_VAKKEN = [['laat', 'Te laat'], ['week', 'Deze week'], ['volgend', 'Volgende week'], ['later', 'Later'], ['geen', 'Zonder deadline']];
export function vbVak(f, t) {
  const zondag = (7 - nul(new Date()).getDay()) % 7; const dl = deadlineVan(f, t);
  if (!dl || dl.over == null) return 'geen'; if (dl.over < 0) return 'laat'; if (dl.over <= zondag) return 'week'; if (dl.over <= zondag + 7) return 'volgend'; return 'later';
}
// Statuswissel met "wacht sinds".
export const statusPatch = (t, s) => ({ status: s, ...(s === 'wacht' && vbStatus(t) !== 'wacht' ? { wacht_sinds: new Date().toISOString().slice(0, 10) } : {}), ...(s !== 'wacht' ? { wacht_sinds: null } : {}) });
