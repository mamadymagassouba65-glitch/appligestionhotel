import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: "autoUpdate",
    manifest: { name: "HMS — Gestion hôtelière", short_name: "HMS", theme_color: "#17445F", background_color: "#ffffff", display: "standalone", start_url: "/", icons: [] },
    // Cache : ressources statiques uniquement. Aucune donnée financière / d'identité en cache hors ligne.
    workbox: { navigateFallback: "/index.html", globPatterns: ["**/*.{js,css,html,svg,png}"], runtimeCaching: [] },
  })],
});
