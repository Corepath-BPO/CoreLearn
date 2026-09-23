import type { MetadataRoute } from "next";

/**
 * The web app manifest, so the learner side can be installed to a phone home
 * screen. `background_color` is the brand near-white rather than pure white:
 * it is the splash colour, and it should match the app background it hands off
 * to. Colours are from `brand/README.md`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CoreLearn",
    short_name: "CoreLearn",
    description: "Workplace learning that people actually finish.",
    start_url: "/",
    display: "standalone",
    background_color: "#FCFDFA",
    theme_color: "#7BC043",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
