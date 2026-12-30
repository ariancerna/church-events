import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorkerRegistration } from "@/components/pwa";
import { APP_NAME, APP_TITLE, CHURCH_NAME } from "@/lib/branding";

// Las mismas dos fuentes de la web de la iglesia. next/font las descarga al
// construir y las sirve desde la propia app: el navegador no llama a Google.
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
});

export const metadata: Metadata = {
  title: APP_TITLE,
  description: `Gestión de inscripciones y pagos de eventos de la iglesia ${CHURCH_NAME}`,
  // Instalada en un iPhone: se abre a pantalla completa, sin barra de Safari.
  // Android saca esta misma información del manifiesto (ver app/manifest.ts),
  // pero iOS la necesita en estas etiquetas.
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    // "default" deja la barra de estado legible en tema claro y oscuro.
    statusBarStyle: "default",
  },
  other: {
    // Next emite el nombre estándar `mobile-web-app-capable`, que iOS solo
    // entiende desde la 16.4 (en versiones anteriores usa el manifiesto o
    // esta etiqueta). Los iPhone más viejos siguen necesitando la de Apple,
    // así que se manda también: sin ella, la app instalada se abre con la
    // barra de Safari encima.
    "apple-mobile-web-app-capable": "yes",
  },
  // Evita que iOS convierta números largos en enlaces de llamada dentro de las
  // tarjetas (los montos se veían como teléfonos).
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // La barra del navegador sigue el azul de la portada (--frame-1), para que
  // las dos se vean de una pieza.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2a6199" },
    { media: "(prefers-color-scheme: dark)", color: "#1c3a5c" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: next-themes escribe la clase del tema en <html>
    // antes de hidratar, y sin esto React avisaría de un desajuste.
    <html
      lang="es"
      className={`${manrope.variable} ${bricolage.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-bg text-fg">
        <ThemeProvider>{children}</ThemeProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
