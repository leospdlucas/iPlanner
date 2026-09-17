/**
 * O ciclo de sincronização, visto do navegador: buscar, mesclar, mandar.
 *
 * Nunca é "enviar o meu por cima do que está lá". Primeiro traz o que o
 * servidor tem, junta com o que existe aqui (mesclar.ts decide item a item) e
 * só então grava o resultado — informando qual versão foi lida. Se outro
 * aparelho gravou nesse meio-tempo, o servidor recusa, devolve o que tem, e a
 * rodada recomeça com o material novo. Assim nada se perde, nem quando os dois
 * aparelhos escrevem ao mesmo tempo.
 *
 * Buscar não baixa o planner inteiro toda vez: o aparelho diz qual versão já
 * tem, e o servidor só manda o conteúdo quando há algo novo.
 */

import { ESQUEMA_ATUAL } from "@/lib/dominio/planner";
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

/** O servidor tem dados de uma versão do app mais nova que esta: melhor não mexer. */
export class AppDesatualizado extends Error {
  constructor() {
    super("há uma versão mais nova do app em outro aparelho — atualize este");
    this.name = "AppDesatualizado";
  }
}

/** O último estado do servidor que este aparelho viu (para não baixar de novo o que não mudou). */
let ultimoVisto: { impressao: string; versao: number; planner: Planner } | null = null;

async function buscar(impressao: string): Promise<RespostaDoServidor> {
  const cabecalhos: Record<string, string> = { "x-impressao": impressao };
  if (ultimoVisto?.impressao === impressao) cabecalhos["x-versao"] = String(ultimoVisto.versao);

  const resposta = await fetch("/api/sincronia", { method: "GET", cache: "no-store", headers: cabecalhos });
  if (!resposta.ok) throw new Error(`o servidor respondeu ${resposta.status}`);
  const corpo = (await resposta.json()) as RespostaDoServidor & { inalterado?: boolean };

  if (corpo.inalterado && ultimoVisto?.impressao === impressao && ultimoVisto.versao === corpo.versao) {
    return { versao: ultimoVisto.versao, planner: ultimoVisto.planner };
  }
  return { versao: corpo.versao, planner: corpo.planner };
}

function lembrar(impressao: string, versao: number, planner: Planner | null): void {
  ultimoVisto = planner ? { impressao, versao, planner } : null;
}

export function esquecerUltimoVisto(): void {
  ultimoVisto = null;
}

export async function sincronizar(
  local: Planner,
  impressao: string,
  agora: number = Date.now(),
): Promise<ResultadoDaSincronizacao> {
  let remoto = await buscar(impressao);

  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
    if (remoto.planner && (remoto.planner.versaoEsquema ?? 1) > ESQUEMA_ATUAL) throw new AppDesatualizado();
    lembrar(impressao, remoto.versao, remoto.planner);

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
      lembrar(impressao, versao, mesclado);
      return { planner: mesclado, versao, mudouAqui, mandou: true };
    }

    if (resposta.status === 426) throw new AppDesatualizado();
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
  esquecerUltimoVisto();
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
