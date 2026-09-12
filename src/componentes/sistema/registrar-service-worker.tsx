"use client";

import { useEffect } from "react";

import { VERSAO } from "@/lib/versao";

/**
 * Registra o service worker — só em produção.
 *
 * Em desenvolvimento um service worker atrapalha mais do que ajuda: guarda
 * chunks antigos do Next e faz parecer que a edição não surtiu efeito. Se
 * houver um registro sobrando de uma sessão de produção na mesma origem
 * (localhost costuma acumular isso), ele é removido.
 *
 * A URL leva ?v=<VERSAO> de propósito: é assim que o arquivo estático
 * public/sw.js sabe a versão do build e carimba o nome do cache sem precisar
 * ser reescrito a cada publicação. Como o script muda de URL a cada versão, o
 * navegador também é obrigado a reinstalar o worker depois do deploy.
 */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((registros) => {
        for (const registro of registros) void registro.unregister();
      });
      return;
    }

    // Depois do load: registrar antes disso disputa banda com o primeiro render.
    const registrar = () => {
      void navigator.serviceWorker.register(`/sw.js?v=${VERSAO}`, { scope: "/" });
    };

    if (document.readyState === "complete") {
      registrar();
      return;
    }

    window.addEventListener("load", registrar, { once: true });
    return () => window.removeEventListener("load", registrar);
  }, []);

  return null;
}
