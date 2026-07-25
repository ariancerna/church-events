"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system" // arranca con la tonalidad del celular/sistema
      enableSystem
      disableTransitionOnChange
      storageKey="iglesia-theme"
    >
      {children}
    </NextThemesProvider>
  );
}
