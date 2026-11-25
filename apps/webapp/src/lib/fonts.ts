import {
  Bricolage_Grotesque,
  Cinzel,
  Cormorant_Garamond,
  Courier_Prime,
  Dancing_Script,
  Figtree,
  Great_Vibes,
  Instrument_Serif,
  Inter,
  Montserrat,
  Playfair_Display,
} from "next/font/google";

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

/* ---- Certificate faces -------------------------------------------------- */

/*
 * Chosen in the certificate designer (DECISIONS 205). Not preloaded: the
 * @font-face rules are declared everywhere, but a browser fetches a face only
 * when something on the page uses it, so a page without a certificate pays
 * nothing. Self-hosted by next/font like the faces above, so the content
 * security policy's `font-src 'self'` still holds.
 */
export const fontCertSerif = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-cert-serif",
  display: "swap",
  preload: false,
});

/*
 * The variable font, not weights 500 and 600 (which it covers). Google now
 * serves this family's fixed weights from `fonts.gstatic.com/l/font?kit=…&
 * skey=…` addresses, and Turbopack's next/font cannot import an address with
 * `&` in it — the build failed with "next/font/google queries have exactly one
 * entry". The variable font still comes from a plain `/s/….woff2` address.
 * DECISIONS 256.
 */
export const fontCertGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-cert-garamond",
  display: "swap",
  preload: false,
});

export const fontCertEngraved = Cinzel({
  subsets: ["latin"],
  variable: "--font-cert-engraved",
  display: "swap",
  preload: false,
});

export const fontCertGeometric = Montserrat({
  subsets: ["latin"],
  variable: "--font-cert-geometric",
  display: "swap",
  preload: false,
});

export const fontCertTypewriter = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-cert-typewriter",
  display: "swap",
  preload: false,
});

export const fontCertScript = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-cert-script",
  display: "swap",
  preload: false,
});

export const fontCertHandwriting = Dancing_Script({
  subsets: ["latin"],
  variable: "--font-cert-handwriting",
  display: "swap",
  preload: false,
});

/** Every certificate face's CSS variable, for the root element. */
export const certificateFontVariables = [
  fontCertSerif,
  fontCertGaramond,
  fontCertEngraved,
  fontCertGeometric,
  fontCertTypewriter,
  fontCertScript,
  fontCertHandwriting,
]
  .map((font) => font.variable)
  .join(" ");
