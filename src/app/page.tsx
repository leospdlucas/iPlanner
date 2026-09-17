"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { diaEmCurso, semanaIdDe, slugDoDia } from "@/lib/dominio/datas";

/**
 * A raiz não tem conteúdo próprio: o app começa no dia de hoje.
 *
 * O redirecionamento é no cliente de propósito. "Hoje" depende do fuso e do
 * relógio do aparelho (até as 04h ainda é o dia anterior), e no servidor (UTC, no Vercel) a virada da meia-noite cairia no dia
 * errado; além disso, a página estática pode ser guardada pelo service worker.
 */
export default function PaginaInicial() {
  const router = useRouter();

  useEffect(() => {
    const hoje = diaEmCurso();
    router.replace(`/semana/${semanaIdDe(hoje)}/${slugDoDia(hoje)}`);
  }, [router]);

  return null;
}
