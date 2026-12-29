// Extra aanwijsbolletjes: hetzelfde icoon wijst naar meer plekken. inst.wijsMeer[sleutel] = [[lon, lat], ...].
const zet = (inst, s, l) => { const n = { ...(inst.wijsMeer || {}) }; if (l.length) n[s] = l; else delete n[s]; return n; };
export const bolErbij = (inst, s, ll) => ({ wijsMeer: zet(inst, s, [...(inst.wijsMeer?.[s] || []), ll]) });
export const bolNaar = (inst, s, i, ll) => ({ wijsMeer: zet(inst, s, (inst.wijsMeer?.[s] || []).map((q, j) => (j === i ? ll : q))) });
export const bolWeg = (inst, s, i) => ({ wijsMeer: zet(inst, s, (inst.wijsMeer?.[s] || []).filter((_, j) => j !== i)) });
