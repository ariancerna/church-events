import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" produce un build mínimo que la imagen Docker copia tal cual.
  // Solo se activa dentro del Dockerfile (que define BUILD_STANDALONE=1); en
  // local se deja apagado para que `npm start` funcione con `next start`.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
};

export default nextConfig;
