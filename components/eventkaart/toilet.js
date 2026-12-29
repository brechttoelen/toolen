// Een rolstoeltoilet staat bijna altijd bij gewone toiletten. Zo'n plek telt daarom ook mee als iemand "Toiletten" kiest.
const alles = (s) => Object.values(typeof s.naam === 'string' ? { nl: s.naam } : s.naam || {}).join(' '); const WC = /toilet|\bwc\b|sanitair/i; const ROL = /rolstoel|\bpmr\b|accessible|wheelchair|barrierefrei|mindervalid/i;
export const isRolstoel = (s) => /toilet-rolstoel/.test(s.icoon || '') || (WC.test(alles(s)) && ROL.test(alles(s)));
export const ROLWOORDEN = ['rolstoel', 'rolstoeltoilet', 'mindervaliden', 'pmr', 'handicap', 'wheelchair', 'accessible', 'rollstuhl'];
// Koppelt de plekken aan de soort met gewone toiletten. Staat die er niet, dan verandert er niets aan het zoeken.
export function koppelToiletten(soorten, plekken) {
  const rol = new Set(soorten.filter((s) => !s.expo && isRolstoel(s)).map((s) => s.id)); if (!rol.size) return; const gewoon = soorten.find((s) => !s.expo && !s.stil && !rol.has(s.id) && WC.test(alles(s)));
  for (const s of soorten) if (rol.has(s.id)) { s.zoek = [...new Set([...(s.zoek || []), ...ROLWOORDEN])]; if (gewoon) s.bij = gewoon.id; } for (const p of plekken) if (rol.has(p.s)) { p.toeg = true; if (gewoon) p.ook = gewoon.id; }
}
