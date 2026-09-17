"use client";

import { useAplicar, usePlanner } from "@/ganchos/planner";
import { atualizarDia, pegarDia } from "@/lib/dominio/planner";
import type { DataISO } from "@/lib/dominio/tipos";

/** O nome que a pessoa dá ao dia ("batismo do Pedro"). Aparece na releitura e na busca. */
export function TituloDoDia({ data }: { data: DataISO }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const titulo = pegarDia(planner, data)?.titulo ?? "";

  return (
    <input
      className="titulo-do-dia"
      value={titulo}
      onChange={(evento) => {
        const valor = evento.target.value;
        aplicar(
          (p) => atualizarDia(p, data, (d) => ({ ...d, titulo: valor })),
          { fundir: `titulo:${data}` },
        );
      }}
      onKeyDown={(evento) => {
        if (evento.key === "Enter" || evento.key === "Escape") evento.currentTarget.blur();
      }}
      placeholder="dar um título ao dia"
      aria-label="Título do dia"
      maxLength={120}
      spellCheck
    />
  );
}
