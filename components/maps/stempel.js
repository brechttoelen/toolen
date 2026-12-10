// Datum en uur vooraan in de naam van een bestand: "261210 2037 Leverplan - Stad Oostende.pdf".
const twee = (n) => String(n).padStart(2, '0');
export const stempel = (d = new Date()) => `${twee(d.getFullYear() % 100)}${twee(d.getMonth() + 1)}${twee(d.getDate())} ${twee(d.getHours())}${twee(d.getMinutes())}`;
export const metStempel = (naam, d = new Date()) => { const n = String(naam || 'document.pdf'); return /^\d{6} \d{4} /.test(n) ? n : `${stempel(d)} ${n}`; };
