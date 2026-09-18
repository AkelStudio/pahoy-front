import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
    // Absolute base: S3/CloudFront serve the SPA from the root and Capacitor
    // serves `dist` at https://localhost. A relative "./" breaks deep links
    // (e.g. /contracts/:id) because assets would resolve under the route path.
    base: "/",
    plugins: [
        react(),
        tailwindcss(),
        VitePWA({
            registerType: "autoUpdate",
            devOptions: { enabled: false },
            workbox: {
                globPatterns: ["**/*.{js,css,html,png,svg,ico}"],
                // Drop precache entries from previous builds so a stale
                // `index.html` cannot outlive the hashed assets it references.
                cleanupOutdatedCaches: true,
                runtimeCaching: [
                    {
                        // `/v1` read-only cache. Auth (`/v1/auth/*`), media presigns,
                        // and any non-GET are intentionally excluded.
                        urlPattern:
                            /\/v1\/(gigs|profile|skills|contracts|reviews|talents|chat)\/.*/,
                        handler: "NetworkFirst",
                        method: "GET",
                        options: {
                            cacheName: "v1-api-cache",
                            expiration: {
                                maxEntries: 50,
                                maxAgeSeconds: 300,
                            },
                            networkTimeoutSeconds: 3,
                            cacheableResponse: {
                                statuses: [0, 200],
                            },
                        },
                    },
                ],
            },
            manifest: {
                name: "Pa·Hoy",
                short_name: "PaHoy",
                description: "Conecta con talento local en tu comunidad",
                theme_color: "#E8590C",
                background_color: "#FFFFFF",
                display: "standalone",
                start_url: "/",
                icons: [
                    {
                        src: "/icons/icon-192x192.png",
                        sizes: "192x192",
                        type: "image/png",
                    },
                    {
                        src: "/icons/icon-512x512.png",
                        sizes: "512x512",
                        type: "image/png",
                        purpose: "any maskable",
                    },
                ],
            },
        }),
    ],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
});
