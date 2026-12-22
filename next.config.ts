import type { NextConfig } from "next";

const config: NextConfig = {
  // node-ical carga archivos en tiempo de ejecución y no se puede empaquetar.
  serverExternalPackages: ["node-ical", "twilio"],
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ],
  }],
};
export default config;
