import type { MetadataRoute } from "next";

/**
 * The marketing site's manifest.
 *
 * `display: "browser"` rather than `standalone`: this is a website somebody
 * reads once before deciding, not an app they install. The app itself is on a
 * different origin and has its own manifest. Colours are from
 * `brand/README.md`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CoreLearn",
    short_name: "CoreLearn",
    description:
      "CoreLearn is a learning platform for workplace training: build a course, enrol your team, and see who finished.",
    start_url: "/",
    display: "browser",
    background_color: "#FCFDFA",
    theme_color: "#7BC043",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
