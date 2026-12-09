import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replace(/\\/g, "/");
          if (!moduleId.includes("/node_modules/")) return undefined;
          if (moduleId.includes("/node_modules/three/")) return "three-vendor";
          if (
            moduleId.includes("/node_modules/@supabase/")
            || moduleId.includes("/node_modules/iceberg-js/")
            || moduleId.includes("/node_modules/tslib/")
          ) return "supabase-vendor";
          if (/\/node_modules\/(gsap|lenis)\//.test(moduleId)) return "motion-vendor";
          if (/\/node_modules\/(react|react-dom|react-router|scheduler|@remix-run\/router)\//.test(moduleId)) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
