// Telefoonnummers in één vorm: internationaal, met vaste groepen per land.
//   België gsm +32 475 12 34 56 · vast +32 59 12 34 56 / +32 2 123 45 67
//   Nederland +31 6 12 34 56 78 · +31 45 535 06 22 · Frankrijk +33 6 12 34 56 78
//   Zwitserland +41 79 123 45 67 · Italië +39 340 882 3412
// Meerdere nummers in één veld blijven gescheiden door " / ". Iets dat niet als nummer herkend wordt, blijft zoals het was.
const groep = (d, pat) => { const uit = []; let i = 0; for (const n of pat) { if (i >= d.length) break; uit.push(d.slice(i, i + n)); i += n; } if (i < d.length) uit.push(d.slice(i)); return uit.join(' '); };

// Nederlandse netnummers van twee cijfers (zonder 0); de rest heeft er drie.
const NL2 = new Set(['10', '13', '15', '20', '23', '24', '26', '30', '33', '35', '36', '38', '40', '43', '45', '46', '50', '53', '55', '58', '70', '71', '72', '73', '74', '75', '76', '77', '78', '79']);

function een(t) {
  const raw = String(t).trim();
  if (!raw) return raw;
  let s = raw.replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (!s.startsWith('+')) {
    if (s.startsWith('32') && s.length >= 10) s = `+${s}`;
    else if (s.startsWith('0')) s = `+32${s.slice(1)}`;
    else if (s.length === 8 || s.length === 9) s = `+32${s}`;
    else return raw;
  }
  const d = s.slice(1);
  if (!/^\d+$/.test(d)) return raw;
  for (const cc of ['32', '31', '33', '41', '39', '44', '49']) {
    if (!d.startsWith(cc)) continue;
    let r = d.slice(cc.length);
    if (r.startsWith('0') && cc !== '39') r = r.slice(1);
    if (cc === '32') {
      if (r.startsWith('4') && r.length === 9) return `+32 ${groep(r, [3, 2, 2, 2])}`;
      if ('2349'.includes(r[0]) && r.length === 8) return `+32 ${groep(r, [1, 3, 2, 2])}`;
      if (r.length === 8) return `+32 ${groep(r, [2, 2, 2, 2])}`;
      return `+32 ${r}`;
    }
    if (cc === '31') {
      if (r.startsWith('6') && r.length === 9) return `+31 ${groep(r, [1, 2, 2, 2, 2])}`;
      if (r.length === 9) return `+31 ${NL2.has(r.slice(0, 2)) ? groep(r, [2, 3, 2, 2]) : groep(r, [3, 2, 2, 2])}`;
      return `+31 ${r}`;
    }
    if (cc === '33' && r.length === 9) return `+33 ${groep(r, [1, 2, 2, 2, 2])}`;
    if (cc === '41' && r.length === 9) return `+41 ${groep(r, [2, 3, 2, 2])}`;
    if (cc === '39') return `+39 ${groep(r, [3, 3, 4])}`;
    return `+${cc} ${r}`;
  }
  return `+${d}`;
}

export function telNorm(t) {
  if (t == null) return t;
  const delen = String(t).split(/\s*\/\s*(?=[+0(\d])/).filter((x) => x.trim());
  if (delen.length > 1 && delen.every((x) => x.replace(/\D/g, '').length >= 8)) return delen.map(een).join(' / ');
  return een(t);
}
