"use client";

import { useEffect } from "react";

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

export function useDia(data: DataISO) {
  return usePlannerStore((estado) => pegarDia(estado.planner, data));
}
