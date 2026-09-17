"use client";

import { useEffect, useSyncExternalStore } from "react";

import { diaEmCurso } from "@/lib/dominio/datas";
import type { DataISO, Planner, SemanaId } from "@/lib/dominio/tipos";
import { faixasDoPreset } from "@/lib/dominio/horarios";
import { garantirSemana, pegarDia, pegarSemana } from "@/lib/dominio/planner";
import { usePlannerStore } from "@/lib/estado/planner-store";

export function usePlanner(): Planner {
  return usePlannerStore((estado) => estado.planner);
}

export function useAplicar() {
  return usePlannerStore((estado) => estado.aplicar);
}

export function useFaixas() {
  const preset = usePlannerStore((estado) => estado.planner.ajustes.presetHorarios);
  return faixasDoPreset(preset);
}

/** Carrega o planner do aparelho uma única vez e garante a semana aberta. */
export function useSemanaGarantida(semanaId: SemanaId) {
  const carregar = usePlannerStore((estado) => estado.carregar);
  const carregado = usePlannerStore((estado) => estado.carregado);
  const aplicar = useAplicar();

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!carregado) return;
    aplicar((planner) => garantirSemana(planner, semanaId), { semHistorico: true });
  }, [carregado, semanaId, aplicar]);

  // O seletor devolve a própria semana (referência estável). Montar um objeto
  // aqui faria o React ver um valor novo a cada render e entrar em laço.
  return usePlannerStore((estado) => pegarSemana(estado.planner, semanaId));
}

function ouvirRelogio(avisar: () => void): () => void {
  const timer = setInterval(avisar, 30_000);
  return () => clearInterval(timer);
}

/**
 * O dia em curso (a virada é às 04h), só no aparelho. No servidor — em UTC, no
 * Vercel — e no primeiro desenho é null: calcular "hoje" ali daria outra data
 * de madrugada e a página chegaria diferente do que o aparelho desenha.
 */
export function useDiaEmCurso(): DataISO | null {
  return useSyncExternalStore(ouvirRelogio, () => diaEmCurso(), () => null);
}

export function useDia(data: DataISO) {
  return usePlannerStore((estado) => pegarDia(estado.planner, data));
}
