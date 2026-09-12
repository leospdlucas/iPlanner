"use client";

import { useEffect } from "react";

import { usePlannerStore } from "@/lib/estado/planner-store";
import { executarSincronizacao } from "@/lib/sincronia/executar";

/**
 * Mantém este aparelho e o servidor no mesmo estado.
 *
 * Sincroniza ao abrir, quando a janela volta ao foco, quando a rede volta, a
 * cada 20 segundos e pouco depois de cada edição. Não desenha nada: o que a
 * pessoa vê é o estado na barra e em Ajustes.
 */

const INTERVALO_MS = 20_000;
const ESPERA_APOS_EDICAO_MS = 2_500;

export function Sincronizador() {
  const chave = usePlannerStore((estado) => estado.sincronia.chave);

  useEffect(() => {
    if (!chave) return;

    let agendado: ReturnType<typeof setTimeout> | null = null;
    const primeira = setTimeout(() => void executarSincronizacao(), 800);
    const relogio = setInterval(() => void executarSincronizacao(), INTERVALO_MS);
    const aoVoltar = () => void executarSincronizacao();
    const aoVisibilizar = () => {
      if (document.visibilityState === "visible") void executarSincronizacao();
    };

    window.addEventListener("focus", aoVoltar);
    window.addEventListener("online", aoVoltar);
    document.addEventListener("visibilitychange", aoVisibilizar);

    // Depois de uma edição local, espera a poeira baixar e manda.
    const cancelarInscricao = usePlannerStore.subscribe((estado, anterior) => {
      if (estado.planner === anterior.planner) return;
      if (agendado) clearTimeout(agendado);
      agendado = setTimeout(() => void executarSincronizacao(), ESPERA_APOS_EDICAO_MS);
    });

    return () => {
      clearTimeout(primeira);
      clearInterval(relogio);
      if (agendado) clearTimeout(agendado);
      window.removeEventListener("focus", aoVoltar);
      window.removeEventListener("online", aoVoltar);
      document.removeEventListener("visibilitychange", aoVisibilizar);
      cancelarInscricao();
    };
  }, [chave]);

  return null;
}
