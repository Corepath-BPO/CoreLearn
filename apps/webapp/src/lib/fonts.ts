import { Bricolage_Grotesque, Figtree, Instrument_Serif, Inter } from "next/font/google";

/* ---- Proposed pairing --------------------------------------------------- */

/** Display face: page titles, big numbers, celebration moments. */
export const fontDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

/** UI and body face: everything else. */
export const fontSans = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

/* ---- Alternative pairing, for the M1 comparison ------------------------- */

/**
 * A deliberately different direction rather than a near-identical grotesque:
 * a warm display serif against a neutral workhorse. Loaded only so the two can
 * be compared on /dev/type; it is dropped once the pairing is chosen.
 */
export const fontAltDisplay = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-instrument-serif",
  display: "swap",
});

export const fontAltSans = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
