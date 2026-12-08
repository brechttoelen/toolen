import { describe, it, expect } from "vitest";
import { codeVan, vrijeCode, lijnMinuten, totaalUren, periodes, kopieVolgendeDag, samenstellingTekst, kwTotaal, kvaNodig, materiaalVoorstel } from "../components/fiche/stroomnoden";

describe("stroomnoden", () => {
  it("geeft letters A, Z, AA", () => {
    expect([codeVan(0), codeVan(25), codeVan(26), codeVan(27)]).toEqual(["A", "Z", "AA", "AB"]);
    expect(vrijeCode([{ code: "A" }, { code: "c" }])).toBe("B");
  });
  it("rekent de duur van een lijn, ook over middernacht", () => {
    expect(lijnMinuten({ van: "12:00", tot: "22:00" })).toBe(600);
    expect(lijnMinuten({ van: "22:00", tot: "04:00" })).toBe(360);
    expect(lijnMinuten({ van: "00:00", tot: "00:00" })).toBe(1440);
    expect(lijnMinuten({ van: "12:00", tot: "" })).toBe(0);
    expect(totaalUren([{ van: "12:00", tot: "00:00" }, { van: "00:00", tot: "22:00" }])).toBe(34);
  });
  it("voegt aansluitende lijnen samen tot één periode", () => {
    const dagNr = (l: { dag: number }) => l.dag;
    const p = periodes([{ dag: 2, van: "00:00", tot: "22:00" }, { dag: 0, van: "12:00", tot: "00:00" }, { dag: 1, van: "00:00", tot: "00:00" }, { dag: 5, van: "07:00", tot: "19:00" }], dagNr);
    expect(p.length).toBe(2);
    expect([p[0].van.dag, p[0].van.min, p[0].tot.dag, p[0].tot.min]).toEqual([0, 720, 2, 1320]);
    expect(p[1].van.lijn.dag).toBe(5);
    expect(periodes([{ dag: 0, van: "", tot: "" }], dagNr)).toEqual([]);
  });
  it("kopieert de laatste lijn naar de volgende dag", () => {
    const k = kopieVolgendeDag([{ anker: "start", dag: 0, van: "07:00", tot: "19:00" }], (l: { anker: string; dag: number }) => ({ anker: l.anker, dag: l.dag + 1 }));
    expect(k && [k.anker, k.dag, k.van, k.tot]).toEqual(["start", 1, "07:00", "19:00"]);
    expect(kopieVolgendeDag([], () => null)).toBe(null);
  });
  it("beschrijft de samenstelling", () => {
    expect(samenstellingTekst({ soort: "opwekking", samenstelling: [{ soort: "generator" }, { soort: "generator" }, { soort: "tank" }, { soort: "batterij" }] })).toBe("2 generatoren, batterij, brandstoftank");
    expect(samenstellingTekst({ soort: "onbepaald", samenstelling: [] })).toBe("Nog te bepalen");
    expect(samenstellingTekst({ soort: "vast", aansluiting: "CEE 63 A 3F" })).toBe("Vaste aansluiting, CEE 63 A 3F");
  });
  it("rekent het gevraagde vermogen en stelt materiaal voor", () => {
    expect(kwTotaal([{ kw: 28 }, { kw: "18" }, { kw: null }])).toBe(46);
    expect(kvaNodig(46)).toBe(58);
    const v = materiaalVoorstel({ soort: "opwekking", materiaal: [{ naam: "aardingspen met kabel" }] }, 60);
    expect(v.map((m: { naam: string }) => m.naam)).toEqual(["Verdeelkast 125 A", "Kabel 125 A, 5 m"]);
    expect(materiaalVoorstel({ soort: "vast", materiaal: [] }, 0)).toEqual([]);
  });
});
