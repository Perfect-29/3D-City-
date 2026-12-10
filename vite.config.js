import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function validatePublicSupabaseEnvironment(mode) {
  const { VITE_SUPABASE_URL: supabaseUrl, VITE_SUPABASE_ANON_KEY: publicKey } = loadEnv(mode, process.cwd(), "");
  if (!supabaseUrl || !publicKey || /^your[-_]/i.test(publicKey)) {
    throw new Error("Production builds require VITE_SUPABASE_URL and a configured VITE_SUPABASE_ANON_KEY.");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error("VITE_SUPABASE_URL must be a valid HTTPS URL.");
  }
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname);
  if (parsedUrl.protocol !== "https:" && !(isLoopback && parsedUrl.protocol === "http:")) {
    throw new Error("VITE_SUPABASE_URL must use HTTPS outside local development.");
  }

  let tokenRole = "";
  const tokenPayload = publicKey.split(".")[1];
  if (tokenPayload) {
    try {
      tokenRole = JSON.parse(Buffer.from(tokenPayload, "base64url").toString("utf8")).role || "";
    } catch {
      tokenRole = "";
    }
  }
  if (publicKey.startsWith("sb_secret_") || tokenRole === "service_role") {
    throw new Error("VITE_SUPABASE_ANON_KEY must be a public anon/publishable key, never a service-role or secret key.");
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === "build") validatePublicSupabaseEnvironment(mode);

  return {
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
  };
});
