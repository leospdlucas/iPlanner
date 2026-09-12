import type { MetadataRoute } from "next";

// O azul-ardósia dos cabeçalhos da planilha original: instalado no celular, o
// app abre com a mesma cara do arquivo que ele substitui. (Arquivos de metadata
// do Next só podem exportar o default, então a cor se repete no layout.)
const COR_ARDOSIA = "#333F50";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "iPlanner",
    short_name: "iPlanner",
    description: "Planejamento semanal por blocos de horário, no seu aparelho.",
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: COR_ARDOSIA,
    theme_color: COR_ARDOSIA,
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icones/icone-512-mascaravel.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
