// Foto verkleinen tot max. 2000 px (JPEG), zo gaat een melding ook met weinig bereik door.
export async function verklein(bestand) {
  try {
    const bmp = await createImageBitmap(bestand);
    const s = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b || bestand), 'image/jpeg', 0.82));
  } catch { return bestand; }
}
