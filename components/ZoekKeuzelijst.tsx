"use client";

import { useEffect } from "react";
import { installeerZoekKeuzelijst } from "./zoekkeuzelijst";

// Elke keuzelijst met meer dan vijf keuzes krijgt een zoekveld (zie zoekkeuzelijst.js).
export default function ZoekKeuzelijst() {
  useEffect(() => { installeerZoekKeuzelijst(); }, []);
  return null;
}
