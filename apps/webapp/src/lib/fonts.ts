import { Bricolage_Grotesque, Figtree } from "next/font/google";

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
