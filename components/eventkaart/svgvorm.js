// Eén vorm als SVG. Alleen echte padtekens en kleurcodes komen erdoor: instellingen en iconen kunnen van iemand anders komen.
const padVeilig = (d) => String(d || '').replace(/[^MLCQZHVASTmlcqzhvast0-9.,\-+eE\s]/g, ''); const kl = (k) => (/^#[0-9a-f]{6}$/i.test(k) ? k : '#000000'); const num = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
let klipNr = 0; export const herstart = () => { klipNr = 0; };
export function vormSvg(v) {
  if (v.klip) { const id = `ek-klip-${klipNr++}`; return `<clipPath id="${id}"><path d="${padVeilig(v.klip)}"/></clipPath><g clip-path="url(#${id})">${v.vormen.map(vormSvg).join('')}</g>`; }
  return `<path d="${padVeilig(v.d)}" fill="${v.vul ? kl(v.vul) : 'none'}"${v.even ? ' fill-rule="evenodd"' : ''}${v.dekking != null && v.dekking < 1 ? ` ${v.vul ? 'fill' : 'stroke'}-opacity="${num(v.dekking)}"` : ''}${v.lijn ? ` stroke="${kl(v.lijn)}" stroke-width="${num(v.dikte)}" stroke-linejoin="round"${v.kap === 'round' ? ` stroke-linecap="round"` : ''}${v.streep ? ` stroke-dasharray="${v.streep.map((x) => Math.round(x * 100) / 100).join(' ')}"` : ''}` : ''}/>`;
}
