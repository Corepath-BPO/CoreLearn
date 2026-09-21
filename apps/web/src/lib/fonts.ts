import { Bricolage_Grotesque, Figtree } from "next/font/google";

export const fontDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

export const fontSans = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});
