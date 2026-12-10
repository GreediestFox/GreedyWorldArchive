import type { MetadataRoute } from "next";

/**
 * Makes the site installable as an app (phone home screen, Chrome/Edge on a PC).
 * The installed app is only a window onto the live site, so it always shows
 * the newest version: nothing of the site is kept for offline use (public/sw.js).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Greedy World Archive",
    short_name: "GW Archive",
    description: "Maps, lore, battlemaps and characters for our tabletop campaigns.",
    start_url: "/campaigns",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0a0506",
    theme_color: "#050304",
    categories: ["games", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
