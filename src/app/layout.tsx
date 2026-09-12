import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Literata, Newsreader } from "next/font/google";

import { RegistrarServiceWorker } from "@/componentes/sistema/registrar-service-worker";
import { VerificadorDeVersao } from "@/componentes/sistema/verificador-de-versao";

import "./globals.css";

// Três vozes, como num caderno bem composto: a serifa de display nos títulos e
// nos rótulos em versalete, a serifa de texto no que a pessoa escreve, e a mono
// tabular nos horários — números que precisam alinhar coluna a coluna.
const serifDeTitulo = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--fonte-serif",
  display: "swap",
});

const serifDeTexto = Literata({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--fonte-texto",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--fonte-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "iPlanner",
  description: "Planejamento semanal por blocos de horário, no seu aparelho.",
  applicationName: "iPlanner",
  appleWebApp: { capable: true, title: "iPlanner", statusBarStyle: "black-translucent" },
  icons: {
    apple: [{ url: "/icones/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#333F50",
  // O planner é uma grade de horários: dar zoom é legítimo, então nada de
  // travar a escala.
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function LayoutRaiz({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${serifDeTitulo.variable} ${serifDeTexto.variable} ${mono.variable}`}
    >
      <body>
        {children}
        <VerificadorDeVersao />
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
