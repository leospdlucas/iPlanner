/**
 * Os "Indicadores" da aba de metas, que na planilha eram contados à mão.
 *
 * A linha "Compromissos" tem duas contagens — Realizados e Adiados — em duas
 * escalas: a semana aberta e o mês inteiro. O mês de uma semana é o mês da
 * quinta-feira (ver datas.ts), então uma semana que atravessa a virada conta
 * para um mês só e a soma fecha.
 *
 * Adiados da semana = compromissos marcados como adiados + os adiados que
 * nasceram de um bloco do dia nesta semana. O que veio herdado da semana
 * anterior não conta de novo: ele já contou quando aconteceu.
 */

import type { MesId, Planner, Semana, SemanaId } from "./tipos";
import { mesDaSemana, semanasDoMes } from "./datas";

export interface Contagem {
  realizados: number;
  adiados: number;
}

export interface PontoDaSerie extends Contagem {
  semana: SemanaId;
  atual: boolean;
}

export interface Indicadores {
  semana: Contagem;
  mes: Contagem;
  metaSemanal: { realizados: number | null; adiados: number | null };
  metaMensal: { realizados: number | null; adiados: number | null };
  /** Uma contagem por semana do mês — alimenta a mini-série ao lado da meta. */
  serie: PontoDaSerie[];
  mesId: MesId;
}

export function contarSemana(semana: Semana | undefined): Contagem {
  if (!semana) return { realizados: 0, adiados: 0 };

  const realizados = semana.compromissos.filter((c) => c.estado === "realizado").length;
  const compromissosAdiados = semana.compromissos.filter((c) => c.estado === "adiado").length;
  const blocosAdiados = semana.adiados.filter((a) => a.blocoRef && !a.herdadoDe).length;

  return { realizados, adiados: compromissosAdiados + blocosAdiados };
}

export function indicadoresDaSemana(planner: Planner, semanaId: SemanaId): Indicadores {
  const mesId = mesDaSemana(semanaId);
  const semanas = semanasDoMes(mesId);

  const serie: PontoDaSerie[] = semanas.map((id) => ({
    semana: id,
    atual: id === semanaId,
    ...contarSemana(planner.semanas[id]),
  }));

  const mes = serie.reduce<Contagem>(
    (soma, ponto) => ({
      realizados: soma.realizados + ponto.realizados,
      adiados: soma.adiados + ponto.adiados,
    }),
    { realizados: 0, adiados: 0 },
  );

  const semana = planner.semanas[semanaId];
  const metaMensal = planner.metasMensais[mesId] ?? { realizados: null, adiados: null };

  return {
    semana: contarSemana(semana),
    mes,
    metaSemanal: semana?.metaSemanal ?? { realizados: null, adiados: null },
    metaMensal,
    serie,
    mesId,
  };
}

/** Quanto da meta já foi cumprido, de 0 a 1 (null quando não há meta). */
export function progresso(realizado: number, meta: number | null): number | null {
  if (meta === null || meta <= 0) return null;
  return Math.min(1, realizado / meta);
}

export function definirMetaSemanal(
  planner: Planner,
  semanaId: SemanaId,
  campo: keyof Contagem,
  valor: number | null,
): Planner {
  const semana = planner.semanas[semanaId];
  if (!semana) return planner;
  return {
    ...planner,
    semanas: {
      ...planner.semanas,
      [semanaId]: { ...semana, metaSemanal: { ...semana.metaSemanal, [campo]: valor } },
    },
  };
}

export function definirMetaMensal(
  planner: Planner,
  mesId: MesId,
  campo: keyof Contagem,
  valor: number | null,
): Planner {
  const atual = planner.metasMensais[mesId] ?? { realizados: null, adiados: null };
  return {
    ...planner,
    metasMensais: { ...planner.metasMensais, [mesId]: { ...atual, [campo]: valor } },
  };
}
