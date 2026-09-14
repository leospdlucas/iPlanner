"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CascoDoApp, type Vista } from "@/componentes/casco/casco-do-app";
import { DiarioDoDia } from "@/componentes/dia/diario-do-dia";
import { PlanejamentoDoDia } from "@/componentes/dia/planejamento-do-dia";
import { ListaDeTarefas } from "@/componentes/metas/lista-de-tarefas";
import { PaginaDeMetas } from "@/componentes/metas/pagina-de-metas";
import { PanoramaDaSemana } from "@/componentes/panorama/panorama-da-semana";
import { useSemanaGarantida } from "@/ganchos/planner";
import {
  SLUGS_DIAS,
  dataDoSlug,
  ehDataISO,
  hojeISO,
  semanaIdDe,
  slugDoDia,
  type SlugDia,
} from "@/lib/dominio/datas";

function abaValida(aba: string): boolean {
  return aba === "metas" || aba === "panorama" || SLUGS_DIAS.includes(aba as SlugDia);
}

export default function PaginaDaSemana() {
  const parametros = useParams<{ semana: string; aba: string }>();
  const router = useRouter();
  const [vista, definirVista] = useState<Vista>("diario");

  const semanaBruta = parametros?.semana ?? "";
  const aba = parametros?.aba ?? "";
  const enderecoValido = ehDataISO(semanaBruta) && semanaIdDe(semanaBruta) === semanaBruta && abaValida(aba);
  const semanaId = enderecoValido ? semanaBruta : semanaIdDe(hojeISO());

  useEffect(() => {
    if (enderecoValido) return;
    const hoje = hojeISO();
    router.replace(`/semana/${semanaIdDe(hoje)}/${slugDoDia(hoje)}`);
  }, [enderecoValido, router]);

  useSemanaGarantida(semanaId);

  if (!enderecoValido) return null;

  if (aba === "metas") {
    return (
      <CascoDoApp
        semanaId={semanaId}
        aba="metas"
        esquerda={<PaginaDeMetas semanaId={semanaId} />}
        direita={<ListaDeTarefas semanaId={semanaId} />}
      />
    );
  }

  if (aba === "panorama") {
    return (
      <CascoDoApp
        semanaId={semanaId}
        aba="panorama"
        esquerda={<PanoramaDaSemana semanaId={semanaId} />}
      />
    );
  }

  const data = dataDoSlug(semanaId, aba as SlugDia);

  return (
    <CascoDoApp
      semanaId={semanaId}
      aba={aba}
      vista={vista}
      aoTrocarVista={definirVista}
      esquerda={<PlanejamentoDoDia data={data} vista={vista} />}
      direita={<DiarioDoDia data={data} />}
    />
  );
}
