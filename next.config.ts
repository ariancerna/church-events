import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" produce un build mínimo que la imagen Docker copia tal cual.
  // Solo se activa dentro del Dockerfile (que define BUILD_STANDALONE=1); en
  // local se deja apagado para que `npm start` funcione con `next start`.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,

  async headers() {
    return [
      {
        // El service worker no puede quedarse cacheado: si el navegador sirve
        // una copia vieja de /sw.js, la app se queda con reglas antiguas y no
        // hay forma de actualizarla. Se revalida en cada carga.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
