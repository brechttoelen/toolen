// Een foto of logo verkleinen vóór het opladen. Doorzichtige delen worden wit: alles gaat als jpg.
export async function kleinereFoto(f, { max = 1400, kwaliteit = 0.78 } = {}) {
  let b; try { b = await createImageBitmap(f); } catch { b = await new Promise((ok, nee) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nee(new Error('Deze foto kan niet gelezen worden.')); i.src = URL.createObjectURL(f); }); }
  const w = b.width || 800; const h = b.height || 800; const s = Math.min(1, max / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, nee) => c.toBlob((q) => (q ? ok(q) : nee(new Error('Deze foto kan niet gelezen worden.'))), 'image/jpeg', kwaliteit));
}
