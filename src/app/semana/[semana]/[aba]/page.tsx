"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CascoDoApp, type Vista } from "@/componentes/casco/casco-do-app";
import { useLeitura } from "@/componentes/diario/leituras";
import { AvaliacaoDaSemana, ReleituraDaSemana } from "@/componentes/diario/releitura-da-semana";
import { ReleituraDoMes } from "@/componentes/diario/releitura-do-mes";
import { SumarioDoDiario } from "@/componentes/diario/sumario-do-diario";
import { DiarioDoDia } from "@/componentes/dia/diario-do-dia";
import { PlanejamentoDoDia } from "@/componentes/dia/planejamento-do-dia";
import { ListaDeTarefas } from "@/componentes/metas/lista-de-tarefas";
import { PaginaDeMetas } from "@/componentes/metas/pagina-de-metas";
import { PanoramaDaSemana } from "@/componentes/panorama/panorama-da-semana";
import { useSemanaGarantida } from "@/ganchos/planner";
import {
  SLUGS_DIAS,
  dataDoSlug,
  diaEmCurso,
  ehDataISO,
  semanaIdDe,
  slugDoDia,
  type SlugDia,
} from "@/lib/dominio/datas";

function abaValida(aba: string): boolean {
  return (
    aba === "metas" || aba === "panorama" || aba === "diario" || SLUGS_DIAS.includes(aba as SlugDia)
  );
}

const VISTA_GUARDADA = "iplanner.vista";

/**
 * A vista do celular (Plano, Plano B ou Diário) fica lembrada durante a sessão:
 * quem está escrevendo o diário e troca de dia continua no diário.
 */
function useVistaLembrada(): [Vista, (vista: Vista) => void] {
  const [vista, definir] = useState<Vista>("diario");

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const guardada = sessionStorage.getItem(VISTA_GUARDADA);
        if (guardada === "diario" || guardada === "alternativo" || guardada === "notas") definir(guardada);
      } catch {
        // sem armazenamento de sessão: começa na grade
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const trocar = (nova: Vista) => {
    definir(nova);
    try {
      sessionStorage.setItem(VISTA_GUARDADA, nova);
    } catch {
      // idem
    }
  };

  return [vista, trocar];
}

export default function PaginaDaSemana() {
  const parametros = useParams<{ semana: string; aba: string }>();
  const router = useRouter();
  const [vista, definirVista] = useVistaLembrada();
  const leitura = useLeitura();

  const semanaBruta = parametros?.semana ?? "";
  const aba = parametros?.aba ?? "";
  const enderecoValido = ehDataISO(semanaBruta) && semanaIdDe(semanaBruta) === semanaBruta && abaValida(aba);
  const semanaId = enderecoValido ? semanaBruta : semanaIdDe(diaEmCurso());

  useEffect(() => {
    if (enderecoValido) return;
    const hoje = diaEmCurso();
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

  if (aba === "diario") {
    if (leitura === "semana") {
      return (
        <CascoDoApp
          semanaId={semanaId}
          aba="diario"
          esquerda={<ReleituraDaSemana semanaId={semanaId} />}
          direita={<AvaliacaoDaSemana semanaId={semanaId} />}
        />
      );
    }
    return (
      <CascoDoApp
        semanaId={semanaId}
        aba="diario"
        esquerda={leitura === "mes" ? <ReleituraDoMes semanaId={semanaId} /> : <SumarioDoDiario />}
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
