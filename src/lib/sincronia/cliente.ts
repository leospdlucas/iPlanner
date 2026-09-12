/**
 * O ciclo de sincronização, visto do navegador: buscar, mesclar, mandar.
 *
 * Nunca é "enviar o meu por cima do que está lá". Primeiro traz o que o
 * servidor tem, junta com o que existe aqui (mesclar.ts decide item a item) e
 * só então grava o resultado — informando qual versão foi lida. Se outro
 * aparelho gravou nesse meio-tempo, o servidor recusa, devolve o que tem, e a
 * rodada recomeça com o material novo. Assim nada se perde, nem quando os dois
 * aparelhos escrevem ao mesmo tempo.
 */

import type { Planner } from "@/lib/dominio/tipos";
import { iguais, mesclarPlanners } from "./mesclar";

const TENTATIVAS = 3;

export const CHAVE_GUARDADA = "iplanner.sincronia.chave";
const VERSAO_GUARDADA = "iplanner.sincronia.versao";

export interface ResultadoDaSincronizacao {
  planner: Planner;
  versao: number;
  /** O planner mudou por causa do que veio do servidor? */
  mudouAqui: boolean;
  /** Foi preciso mandar algo para o servidor? */
  mandou: boolean;
}

interface RespostaDoServidor {
  versao: number;
  planner: Planner | null;
}

async function buscar(impressao: string): Promise<RespostaDoServidor> {
  const resposta = await fetch("/api/sincronia", {
    method: "GET",
    cache: "no-store",
    headers: { "x-impressao": impressao },
  });
  if (!resposta.ok) throw new Error(`o servidor respondeu ${resposta.status}`);
  return (await resposta.json()) as RespostaDoServidor;
}

export async function sincronizar(
  local: Planner,
  impressao: string,
  agora: number = Date.now(),
): Promise<ResultadoDaSincronizacao> {
  let remoto = await buscar(impressao);

  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
    const mesclado = remoto.planner ? mesclarPlanners(local, remoto.planner, agora) : local;
    const mudouAqui = !iguais(mesclado, local);

    if (remoto.planner && iguais(mesclado, remoto.planner)) {
      return { planner: mesclado, versao: remoto.versao, mudouAqui, mandou: false };
    }

    const resposta = await fetch("/api/sincronia", {
      method: "PUT",
      cache: "no-store",
      headers: { "content-type": "application/json", "x-impressao": impressao },
      body: JSON.stringify({ versaoEsperada: remoto.versao, planner: mesclado }),
    });

    if (resposta.ok) {
      const { versao } = (await resposta.json()) as { versao: number };
      return { planner: mesclado, versao, mudouAqui, mandou: true };
    }

    if (resposta.status !== 409) throw new Error(`o servidor respondeu ${resposta.status}`);

    // Outro aparelho chegou primeiro: recomeça com o que ele gravou.
    const conflito = (await resposta.json()) as RespostaDoServidor;
    remoto = { versao: conflito.versao, planner: conflito.planner };
  }

  throw new Error("outro aparelho está gravando ao mesmo tempo; tentaremos de novo");
}

/* ------------------------------------------------- memória local do aparelho */

export function lerChaveGuardada(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    return localStorage.getItem(CHAVE_GUARDADA);
  } catch {
    return null;
  }
}

export function guardarChave(chave: string | null): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (chave) localStorage.setItem(CHAVE_GUARDADA, chave);
    else {
      localStorage.removeItem(CHAVE_GUARDADA);
      localStorage.removeItem(VERSAO_GUARDADA);
    }
  } catch {
    // Modo privado: o sincronismo vale só enquanto a aba estiver aberta.
  }
}

export function lerVersaoGuardada(): number {
  if (typeof localStorage === "undefined") return 0;
  const bruto = Number(localStorage.getItem(VERSAO_GUARDADA) ?? 0);
  return Number.isInteger(bruto) && bruto >= 0 ? bruto : 0;
}

export function guardarVersao(versao: number): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(VERSAO_GUARDADA, String(versao));
  } catch {
    // idem
  }
}
