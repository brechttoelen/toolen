// Lagen tonen of verbergen is per gebruiker: wie een laag verbergt, doet dat enkel voor zichzelf (bewaard in deze
// browser, per plan). De stand in de databank (lagen.zichtbaar) is de standaard voor wie nog niets koos, en voor
// deellinks. "Voor iedereen zo instellen" in het laagmenu schrijft die standaard.
const sleutel = (planId) => `fm-lagenzicht-${planId}`;
export function leesLaagZicht(planId) {
  if (!planId || typeof localStorage === 'undefined') return {};
  try { const v = JSON.parse(localStorage.getItem(sleutel(planId)) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
export function bewaarLaagZicht(planId, zicht) {
  if (!planId || typeof localStorage === 'undefined') return;
  try { if (Object.keys(zicht).length) localStorage.setItem(sleutel(planId), JSON.stringify(zicht)); else localStorage.removeItem(sleutel(planId)); } catch {}
}
// Lagen met de eigen keuze erover (zelfde objecten waar niets verandert).
export function metLaagZicht(lagen, zicht) {
  if (!zicht || !Object.keys(zicht).length) return lagen;
  return lagen.map((l) => (l.id in zicht && !!zicht[l.id] !== !!l.zichtbaar ? { ...l, zichtbaar: !!zicht[l.id] } : l));
}
