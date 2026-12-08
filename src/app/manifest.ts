import type { MetadataRoute } from "next";

// Web app manifest (served at /manifest.webmanifest): what makes KiaCode installable on a phone's
// home screen / as a desktop app. Icons are generated from the "</>" logo (public/icons/).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "KiaCode — apprendre à coder et découvrir l'IA",
    short_name: "KiaCode",
    description:
      "Un parcours pas à pas pour apprendre la logique de la programmation, du pseudocode jusqu'à Python et l'intelligence artificielle.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F4F7FB",
    theme_color: "#F4F7FB",
    categories: ["education"],
    icons: [
      { src: "/icons/icon-192.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
