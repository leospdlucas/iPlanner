"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { VERSAO, versaoEhMaior } from "@/lib/versao";

/**
 * Mantém o navegador na versão publicada.
 *
 * A versão que este código roda foi embutida no build; /api/versao responde a
 * versão do deploy atual. Quando o servidor está à frente, houve deploy novo:
 * limpamos os caches do PWA, mandamos o service worker se atualizar e
 * recarregamos. "Instalar" um app web é isto — buscar os arquivos novos.
 *
 * Cuidados:
 * - Só recarrega quando o servidor está REALMENTE à frente (semver numérico),
 *   nunca por versão igual ou por resposta inválida.
 * - Guarda em sessionStorage a versão para a qual já recarregou, para não entrar
 *   em laço se a CDN demorar a propagar o build novo.
 * - O planner vive no IndexedDB, que sobrevive ao reload; recarregar não perde
 *   nada já salvo. O aviso na tela existe para o usuário entender por que a
 *   página piscou no meio de uma edição.
 */

const INTERVALO_MS = 5 * 60 * 1000;
const ESPERA_ANTES_DO_RELOAD_MS = 1500;
const CHAVE_SESSAO = "iplanner.versao.recarregando";

export function VerificadorDeVersao() {
  const [atualizandoPara, setAtualizandoPara] = useState<string | null>(null);
  const ocupado = useRef(false);

  const verificar = useCallback(async () => {
    if (ocupado.current) return;

    try {
      const resposta = await fetch("/api/versao", { cache: "no-store" });
      if (!resposta.ok) return;

      const dados = (await resposta.json()) as { versao?: unknown };
      const publicada = typeof dados.versao === "string" ? dados.versao : "";
      if (!versaoEhMaior(publicada, VERSAO)) return;

      // Já tentamos recarregar para esta versão nesta sessão? Não insista.
      if (sessionStorage.getItem(CHAVE_SESSAO) === publicada) return;
      sessionStorage.setItem(CHAVE_SESSAO, publicada);
      ocupado.current = true;
      setAtualizandoPara(publicada);

      try {
        if ("caches" in window) {
          const chaves = await caches.keys();
          await Promise.all(chaves.map((chave) => caches.delete(chave)));
        }
        if ("serviceWorker" in navigator) {
          const registros = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registros.map((registro) => registro.update()));
        }
      } catch {
        // Sem cache ou sem service worker para limpar: recarregar já resolve.
      }

      setTimeout(() => window.location.reload(), ESPERA_ANTES_DO_RELOAD_MS);
    } catch {
      // Sem rede ou rota fora do ar: tenta de novo no próximo ciclo.
    }
  }, []);

  useEffect(() => {
    // A primeira consulta espera o primeiro desenho da tela: atualização é
    // assunto de segundo plano, não pode disputar banda com a grade do dia.
    const primeira = setTimeout(() => void verificar(), 1200);

    const timer = setInterval(() => void verificar(), INTERVALO_MS);
    const aoFocar = () => void verificar();
    const aoMudarVisibilidade = () => {
      if (document.visibilityState === "visible") void verificar();
    };

    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoMudarVisibilidade);

    return () => {
      clearTimeout(primeira);
      clearInterval(timer);
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [verificar]);

  if (!atualizandoPara) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="aviso"
    >
      Atualizando para a versão {atualizandoPara}…
    </div>
  );
}
