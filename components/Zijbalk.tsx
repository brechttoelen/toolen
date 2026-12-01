"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ToolenTeken } from "./ToolenLogo";
import { supabaseBrowser } from "@/lib/supabase/client";
import { orgAdres, centraalAdres } from "@/lib/adres";
import SessieWacht from "./SessieWacht";
import { MetToolen, OrgLogo } from "./Huisstijl";
import type { Huisstijl } from "@/lib/huisstijl";

type Org = { slug: string; naam: string; kort?: string; pakket?: string };
type Props = {
  organisatie: Org;
  organisaties: { slug: string; naam: string; rol: string }[];
  gebruiker: { naam?: string | null; email?: string | null };
  rol?: string;
  platform: boolean;
  plaatsen?: number | null;
  melding?: string | null;
  extra?: React.ReactNode;
  huisstijl?: Huisstijl;
  feedback?: boolean;
  branding?: boolean;
  fiche?: boolean;
  children: React.ReactNode;
};

const ROL: Record<string, string> = { eigenaar: "Eigenaar", beheerder: "Beheerder", bewerker: "Bewerker", lezer: "Lezer" };
const PAKKET: Record<string, string> = { proef: "Proef", event: "Event", pro: "Pro", organisatie: "Organisatie", maatwerk: "Maatwerk" };

// De editor, de opbouwmodus en de export krijgen het volledige scherm.
// Het plan zelf is volledig scherm; de projectfiche van een plan (/maps/<id>/fiche) houdt de zijbalk.
const VOL_SCHERM = /\/maps\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/(?!fiche)|$)/i;

function initialen(naam?: string | null, email?: string | null) {
  const delen = (naam || email || "?").trim().split(/[\s.@]+/).filter(Boolean);
  return ((delen[0]?.[0] || "") + (delen[1]?.[0] || "")).toUpperCase() || "?";
}

// Schil van Toolen Maps binnen een organisatie: navy kolom links, licht werkvlak rechts.
export default function Zijbalk({ organisatie, organisaties, gebruiker, rol, platform, plaatsen, melding, extra, huisstijl = null, feedback = false, branding = false, fiche = false, children }: Props) {
  const pad = usePathname() || "";
  const [orgOpen, setOrgOpen] = useState(false);
  const [ikOpen, setIkOpen] = useState(false);
  // Menu inklappen (meer plaats voor brede schermen zoals de planning); onthouden per browser.
  const [dicht, setDicht] = useState(false);
  useEffect(() => { try { setDicht(window.localStorage.getItem("t-zij-dicht") === "1"); } catch {} }, []);
  const zetDicht = (v: boolean) => { setDicht(v); try { window.localStorage.setItem("t-zij-dicht", v ? "1" : "0"); } catch {} };
  const orgRef = useRef<HTMLDivElement>(null);
  const ikRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dicht = (e: MouseEvent) => {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) setOrgOpen(false);
      if (ikRef.current && !ikRef.current.contains(e.target as Node)) setIkOpen(false);
    };
    document.addEventListener("mousedown", dicht);
    return () => document.removeEventListener("mousedown", dicht);
  }, []);

  if (VOL_SCHERM.test(pad)) return <><SessieWacht />{children}</>;

  const beheerder = rol === "eigenaar" || rol === "beheerder";
  const p = pad.replace(/^\/[^/]+(?=\/maps|\/instellingen)/, ""); // /flcs/maps/x → /maps/x (preview zonder subdomein)
  const actief = (href: string) => (href === "/maps" ? p === "/maps" || p === "/maps/" : p.startsWith(href));
  const links = [
    { href: "/maps", tekst: "Overzicht", ic: "M3 10.5 10 4l7 6.5V17h-4.5v-4.5h-5V17H3z" },
    { href: "/maps/plannen", tekst: "Plannen", ic: "M3 5.5 7.5 4l5 1.5L17 4v10.5L12.5 16l-5-1.5L3 16zM7.5 4v10.5M12.5 5.5V16" },
    { href: "/maps/bibliotheek", tekst: "Bibliotheek", ic: "M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z" },
    ...(branding ? [{ href: "/maps/branding", tekst: "Branding", ic: "M4 16V4h9l3 3-3 3H4" }] : []),
    { href: "/maps/leveranciers", tekst: "Leveranciers", ic: "M2.5 6h9v7.5h-9zM11.5 8.5h3.5l2.5 2.5v2.5h-6zM6 16a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM14 16a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" },
    ...(fiche ? [{ href: "/maps/taken", tekst: "Mijn taken", ic: "M4 4.5h12v11H4zM7 10l2 2 4-4.5" }] : []),
  ];
  const Ic = ({ d }: { d: string }) => <svg className="t-zij-ic" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /></svg>;

  async function uitloggen() {
    await supabaseBrowser().auth.signOut();
    window.location.href = centraalAdres("/login");
  }

  return (
    <div className={`t-schil${dicht ? " zij-dicht" : ""}`}>
      <SessieWacht />
      <nav className="t-zij" aria-label="Hoofdmenu">
        <button className="t-zij-klap" aria-label={dicht ? "Menu openklappen" : "Menu inklappen"} title={dicht ? "Menu openklappen" : "Menu inklappen"} aria-expanded={!dicht} onClick={() => zetDicht(!dicht)}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={dicht ? "M5 3l4 4-4 4" : "M9 3L5 7l4 4"} stroke="currentColor" strokeWidth="1.8" fill="none" /></svg></button>
        {huisstijl && (huisstijl.logo_donker || huisstijl.logo_licht) ? (
          <Link href="/maps" className="t-zij-merk t-zij-eigen" aria-label={huisstijl.naam || organisatie.naam}>
            <OrgLogo huisstijl={huisstijl} donker hoogte={34} />
          </Link>
        ) : (
          <Link href="/maps" className="t-zij-merk">
            <ToolenTeken grootte={30} />
            <span>toolen<small>maps</small></span>
          </Link>
        )}

        <div ref={orgRef} style={{ position: "relative" }}>
          {/* Eén organisatie: gewoon tonen, er valt niets te wisselen. */}
          <button className={`t-zij-org${organisaties.length > 1 ? "" : " vast"}`} onClick={organisaties.length > 1 ? () => setOrgOpen(!orgOpen) : undefined} aria-expanded={organisaties.length > 1 ? orgOpen : undefined} disabled={organisaties.length <= 1}>
            <span className="t-zij-orgteken">{(organisatie.kort || organisatie.naam).slice(0, 4).toUpperCase()}</span>
            <span className="t-zij-orgnaam">
              <b>{organisatie.naam}</b>
              <small>{[PAKKET[organisatie.pakket || ""] || organisatie.pakket, plaatsen ? `${plaatsen} plaatsen` : null].filter(Boolean).join(" · ")}</small>
            </span>
            {organisaties.length > 1 && <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 5.5l3 3 3-3" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>}
          </button>
          {orgOpen && organisaties.length > 1 && (
            <div className="t-menu" style={{ left: 0, right: 0, minWidth: 0, top: "calc(100% + 6px)" }}>
              <div className="kop">Organisaties</div>
              {organisaties.map((o) => (
                <a key={o.slug} href={orgAdres(o.slug)} style={o.slug === organisatie.slug ? { fontWeight: 600 } : undefined}>
                  <span style={{ flex: 1 }}>{o.naam}</span>
                  <span className="t-stil" style={{ fontSize: 12 }}>{ROL[o.rol] || o.rol}</span>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="t-zij-links">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={actief(l.href) ? "aan" : ""} aria-current={actief(l.href) ? "page" : undefined} title={dicht ? l.tekst : undefined} aria-label={l.tekst}><Ic d={l.ic} /><span className="t-zij-tk">{l.tekst}</span></Link>
          ))}
        </div>

        {(beheerder || platform) && (
          <div className="t-zij-links">
            <span className="t-zij-kop">Organisatie</span>
            {beheerder && <Link href="/instellingen" className={p.startsWith("/instellingen") ? "aan" : ""} title={dicht ? "Leden en pakket" : undefined} aria-label="Leden en pakket"><Ic d="M7 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2.5 16c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5M13.5 9a2 2 0 1 0 0-4M14 11.5c2 .3 3.5 2 3.5 4.5" /><span className="t-zij-tk">Leden en pakket</span></Link>}
            {feedback && beheerder && <Link href="/maps/feedback" className={p.startsWith("/maps/feedback") ? "aan" : ""} title={dicht ? "Alle feedback" : undefined} aria-label="Alle feedback"><Ic d="M3.5 4.5h13v9h-7l-3.5 3v-3h-2.5z" /><span className="t-zij-tk">Alle feedback</span></Link>}
            {platform && <a href={centraalAdres("/beheer")} title={dicht ? "Platformbeheer" : undefined} aria-label="Platformbeheer"><Ic d="M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 3v2M10 15v2M3 10h2M15 10h2M5 5l1.5 1.5M13.5 13.5 15 15M15 5l-1.5 1.5M6.5 13.5 5 15" /><span className="t-zij-tk">Platformbeheer</span></a>}
          </div>
        )}

        <div className="t-zij-voet" ref={ikRef}>
          {feedback && extra}
          <button className="t-zij-ik" onClick={() => setIkOpen(!ikOpen)} aria-expanded={ikOpen}>
            <span className="t-avatar" style={{ background: "#28B571" }}>{initialen(gebruiker.naam, gebruiker.email)}</span>
            <span className="t-zij-orgnaam"><b>{gebruiker.naam || gebruiker.email}</b><small>{ROL[rol || ""] || rol}</small></span>
          </button>
          {ikOpen && (
            <div className="t-menu" style={{ left: 0, right: 0, minWidth: 0, top: "auto", bottom: "calc(100% + 6px)" }}>
              <div className="kop">{gebruiker.email}</div>
              <a href={centraalAdres(`/account?verder=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`)}>Mijn account</a>
              <a href={centraalAdres("/wachtwoord")}>Wachtwoord wijzigen</a>
              <a href={centraalAdres("/mfa")}>Tweestapsverificatie</a>
              <hr />
              <button onClick={uitloggen}>Uitloggen</button>
            </div>
          )}
          {huisstijl && <MetToolen huisstijl={huisstijl} donker style={{ padding: "4px 10px 0" }} />}
        </div>
      </nav>
      <div className="t-werk">
        {melding && <div className="t-melding" style={{ borderRadius: 0, background: "var(--t-let-op-zacht)", color: "var(--t-let-op)", padding: "8px 20px" }}>{melding}</div>}
        {children}
      </div>
    </div>
  );
}
