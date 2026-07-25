import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { APP_TITLE, CHURCH_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: APP_TITLE,
  description: `Gestión de inscripciones y pagos de eventos de la iglesia ${CHURCH_NAME}`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Pinta la barra del navegador del celular acorde al tema activo.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f0b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: next-themes escribe la clase del tema en <html>
    // antes de hidratar, y sin esto React avisaría de un desajuste.
    <html lang="es" suppressHydrationWarning>
      <body className="min-h-dvh bg-bg text-fg">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
