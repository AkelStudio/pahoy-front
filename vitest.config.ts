import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    test: {
        environment: "jsdom",
        globals: true,
        setupFiles: ["./src/test-setup.ts"],
        // Never discover tests inside Agent Manager worktrees (each is a full
        // repo copy with its own suite/config).
        exclude: ["**/node_modules/**", "**/dist/**", ".kilo/**"],
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
});
