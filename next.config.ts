import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La app no usa next/image. Sin esto, su servicio de reducir imágenes queda
  // abierto a cualquiera, y en Vercel gasta la cuota del plan.
  images: { unoptimized: true },

  async headers() {
    return [
      {
        // Cabeceras de seguridad para toda la app. Antes las ponía el proxy que
        // había delante; ahora no hay ninguno, así que las pone Next.
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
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
