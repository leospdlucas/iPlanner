/**
 * A régua de horários do dia.
 *
 * A planilha original usa 30 faixas: de hora em hora das 7h às 9h, de meia em
 * meia hora das 9h às 21h e de hora em hora das 21h até 00h (ver ESPEC 1.4).
 * O app mostra as 24 horas do dia do planner, das 04h às 04h: quem escreve
 * depois da meia-noite ainda está no dia que começou.
 * Guardamos início e fim em MINUTOS (não em índice de linha) para que trocar de
 * preset não perca bloco nenhum — o bloco só é reencaixado na borda mais
 * próxima na hora de mostrar.
 */

import type { Minutos, PresetHorarios } from "./tipos";

export interface FaixaHoraria {
  /** Minutos desde 00:00. */
  inicio: Minutos;
  /** Exclusivo. */
  fim: Minutos;
  /** Como a planilha escreve: "7h", "09:30", "00h". */
  rotulo: string;
  /** Começa numa hora cheia? (a linha ganha traço mais forte). */
  cheia: boolean;
}

export const MINUTOS_POR_DIA = 1440;

/**
 * Quando o dia do planner vira: 04h. Quem escreve o diário depois da meia-noite
 * ainda está vivendo o dia anterior — e a grade desse dia vai até as 04h.
 */
export const VIRADA_DO_DIA: Minutos = 4 * 60;

/** "7h", "09:30", "00h" — o mesmo estilo misto da planilha. */
export function rotuloDeMinutos(minutos: Minutos): string {
  const total = ((Math.round(minutos) % MINUTOS_POR_DIA) + MINUTOS_POR_DIA) % MINUTOS_POR_DIA;
  const hora = Math.floor(total / 60);
  const minuto = total % 60;
  if (minuto === 0) return hora === 0 ? "00h" : `${hora}h`;
  return `${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}`;
}

/** "9:30 – 12:30" (para descrever um bloco). */
export function rotuloDeIntervalo(inicio: Minutos, fim: Minutos): string {
  return `${rotuloDeMinutos(inicio)} – ${rotuloDeMinutos(fim)}`;
}

function faixa(inicio: Minutos, fim: Minutos): FaixaHoraria {
  return { inicio, fim, rotulo: rotuloDeMinutos(inicio), cheia: inicio % 60 === 0 };
}

function sequencia(de: Minutos, ate: Minutos, passo: number): FaixaHoraria[] {
  const faixas: FaixaHoraria[] = [];
  for (let m = de; m < ate; m += passo) faixas.push(faixa(m, m + passo));
  return faixas;
}

/** Onde o dia do planner acaba: 04h do dia seguinte. */
export const FIM_DO_DIA: Minutos = MINUTOS_POR_DIA + VIRADA_DO_DIA;

/**
 * As 30 linhas do arquivo original: 7h, 8h, 9h, 09:30, …, 20:30, 21h, 22h, 23h,
 * 00h. É o que a exportação e a importação da planilha usam como base.
 */
export const FAIXAS_DA_PLANILHA_ORIGINAL: readonly FaixaHoraria[] = Object.freeze([
  ...sequencia(7 * 60, 9 * 60, 60),
  ...sequencia(9 * 60, 21 * 60, 30),
  ...sequencia(21 * 60, 25 * 60, 60),
]);

/**
 * A régua "como na planilha" do app: as 30 linhas originais no meio, e o resto
 * das 24 horas de hora em hora — 4h, 5h e 6h antes; 1h, 2h e 3h depois.
 */
export const FAIXAS_PLANILHA: readonly FaixaHoraria[] = Object.freeze([
  ...sequencia(VIRADA_DO_DIA, 7 * 60, 60),
  ...FAIXAS_DA_PLANILHA_ORIGINAL,
  ...sequencia(25 * 60, FIM_DO_DIA, 60),
]);

/** 04h às 04h, de meia em meia hora. */
export const FAIXAS_MEIA_HORA: readonly FaixaHoraria[] = Object.freeze(
  sequencia(VIRADA_DO_DIA, FIM_DO_DIA, 30),
);

/** 04h às 04h, de hora em hora. */
export const FAIXAS_HORA: readonly FaixaHoraria[] = Object.freeze(sequencia(VIRADA_DO_DIA, FIM_DO_DIA, 60));

export function faixasDoPreset(preset: PresetHorarios): readonly FaixaHoraria[] {
  switch (preset) {
    case "meia-hora":
      return FAIXAS_MEIA_HORA;
    case "hora":
      return FAIXAS_HORA;
    default:
      return FAIXAS_PLANILHA;
  }
}

export function inicioDaGrade(faixas: readonly FaixaHoraria[]): Minutos {
  return faixas[0]?.inicio ?? 0;
}

export function fimDaGrade(faixas: readonly FaixaHoraria[]): Minutos {
  return faixas[faixas.length - 1]?.fim ?? MINUTOS_POR_DIA;
}

/** Índice da faixa que contém o minuto, ou -1 fora da grade. */
export function indiceDaFaixa(faixas: readonly FaixaHoraria[], minutos: Minutos): number {
  return faixas.findIndex((f) => minutos >= f.inicio && minutos < f.fim);
}

/** Índice da faixa onde um bloco que começa aqui deve começar (encaixa para trás). */
export function indiceDeInicio(faixas: readonly FaixaHoraria[], minutos: Minutos): number {
  if (minutos <= inicioDaGrade(faixas)) return 0;
  if (minutos >= fimDaGrade(faixas)) return faixas.length - 1;
  const exato = faixas.findIndex((f) => f.inicio === minutos);
  if (exato >= 0) return exato;
  const dentro = indiceDaFaixa(faixas, minutos);
  return dentro >= 0 ? dentro : 0;
}

/** Índice da última faixa ocupada por um bloco que termina aqui (fim exclusivo). */
export function indiceDeFim(faixas: readonly FaixaHoraria[], minutos: Minutos): number {
  if (minutos <= inicioDaGrade(faixas)) return 0;
  if (minutos >= fimDaGrade(faixas)) return faixas.length - 1;
  const exato = faixas.findIndex((f) => f.fim === minutos);
  if (exato >= 0) return exato;
  const dentro = indiceDaFaixa(faixas, minutos);
  return dentro >= 0 ? dentro : faixas.length - 1;
}

/** Encaixa um par de minutos nas bordas do preset, garantindo pelo menos uma faixa. */
export function encaixarIntervalo(
  faixas: readonly FaixaHoraria[],
  inicio: Minutos,
  fim: Minutos,
): { inicio: Minutos; fim: Minutos; primeira: number; ultima: number } {
  const primeira = indiceDeInicio(faixas, Math.min(inicio, fim));
  const ultima = Math.max(primeira, indiceDeFim(faixas, Math.max(inicio, fim)));
  return {
    inicio: faixas[primeira]!.inicio,
    fim: faixas[ultima]!.fim,
    primeira,
    ultima,
  };
}

/** Quantas faixas o intervalo ocupa neste preset (mínimo 1). */
export function quantidadeDeFaixas(
  faixas: readonly FaixaHoraria[],
  inicio: Minutos,
  fim: Minutos,
): number {
  const { primeira, ultima } = encaixarIntervalo(faixas, inicio, fim);
  return ultima - primeira + 1;
}

/** Minutos correspondentes a um índice de linha da planilha (0 = linha 4 = 7h). */
export function minutosDaLinhaDaPlanilha(indice: number): { inicio: Minutos; fim: Minutos } | null {
  const f = FAIXAS_DA_PLANILHA_ORIGINAL[indice];
  return f ? { inicio: f.inicio, fim: f.fim } : null;
}
