const g = (n) => { const s = n.toFixed(3); return s.replace(/\.?0+$/, '') || '0'; };
export function kubisch(d) {
  if (!d.includes('Q')) return d; let x = 0; let y = 0;
  return d.replace(/([MLCQZ])([^MLCQZ]*)/g, (_, k, r) => { const a = r.trim() ? r.trim().split(/[\s,]+/).map(Number) : []; if (k === 'Q') { const [x1, y1, x2, y2] = a; const u = `C${g(x + (2 / 3) * (x1 - x))} ${g(y + (2 / 3) * (y1 - y))} ${g(x2 + (2 / 3) * (x1 - x2))} ${g(y2 + (2 / 3) * (y1 - y2))} ${g(x2)} ${g(y2)}`; x = x2; y = y2; return u; } if (a.length) { x = a[a.length - 2]; y = a[a.length - 1]; } return k + r; });
}
