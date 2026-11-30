import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { viteSingleFile } from "vite-plugin-singlefile";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Allow NEXT_PUBLIC_* (common in Next.js templates) alongside VITE_*
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
    // `vite build --mode standalone` → one self-contained HTML file (JS, CSS, images inlined)
    mode === 'standalone' && viteSingleFile(),
  ].filter(Boolean),
  build:
    mode === 'standalone'
      ? {
          outDir: 'dist-standalone',
          emptyOutDir: true,
          rollupOptions: { input: path.resolve(__dirname, 'standalone.html') },
        }
      : undefined,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
