import { defineConfig, loadEnv } from "vite";
import tailwind from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  const supabase = command === "serve" && loadEnv(mode, process.cwd()).VITE_SUPABASE_URL;
  return {
    plugins: [tailwind()],
    server: supabase ? {
      proxy: {
        "^/functions/v1/consultar-(?:boleto|disponibilidad)(?:\\?|$)": {
          target: supabase,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("proxyReq", (solicitud) => solicitud.removeHeader("cookie"));
          },
        },
      },
    } : undefined,
  };
});
