// Eén klembord voor alle bouwers: wat je in de ene bouwer (of in een gekoppelde tent) kopieert, kan je in de
// andere plakken als het daar past. Leeft zolang de pagina open is.
let inhoud = null;
export const zetKlembord = (x) => { inhoud = x ? { ...x, toen: Date.now() } : null; };
export const klembord = (soort = null) => (inhoud && (!soort || String(inhoud.soort).startsWith(soort)) ? inhoud : null);
