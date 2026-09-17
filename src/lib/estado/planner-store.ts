/**
 * O estado do app: um planner só, com desfazer/refazer e gravação automática.
 *
 * As telas nunca alteram o planner na mão — chamam `aplicar` com uma função
 * pura do domínio. Assim todo caminho de edição passa pelo mesmo lugar: entra
 * no histórico, marca "salvando" e encosta no IndexedDB.
 *
 * Edições de texto seguidas (digitar numa linha) são fundidas no histórico com
 * a chave `fundir`, senão um Ctrl+Z desfaria uma letra por vez.
 *
 * O histórico guarda passos (como era antes, como ficou depois) e desfazer
 * aplica o inverso do passo sobre o planner de AGORA (ver reverter.ts). Voltar
 * a uma foto antiga apagaria o que chegou de outro aparelho no meio do caminho.
 */

import { create } from "zustand";

import type { Planner } from "@/lib/dominio/tipos";
import { criarPlanner, normalizarPlanner } from "@/lib/dominio/planner";
import { carimbarMudancas } from "@/lib/sincronia/carimbo";
import { guardarChave, lerChaveGuardada } from "@/lib/sincronia/cliente";
import { agendarGravacao, carregarPlanner } from "./persistencia";
import { reverter } from "./reverter";

const LIMITE_HISTORICO = 120;
const JANELA_DE_FUSAO_MS = 900;

export type EstadoDaSincronia = "desligada" | "ociosa" | "sincronizando" | "erro" | "sem-rede";

export interface Sincronia {
  /** A chave de pareamento deste aparelho; null = sincronismo desligado. */
  chave: string | null;
  estado: EstadoDaSincronia;
  /** Quando terminou a última sincronização bem-sucedida. */
  em: number | null;
  detalhe?: string;
}

interface OpcoesDeAplicacao {
  /** Não entra no histórico (navegação, ajustes de visualização). */
  semHistorico?: boolean;
  /** Edições seguidas com a mesma chave viram um passo só de desfazer. */
  fundir?: string;
}

/** Um passo do histórico: o planner antes e depois dele. */
export interface Passo {
  antes: Planner;
  depois: Planner;
}

interface EstadoDoPlanner {
  planner: Planner;
  carregado: boolean;
  salvando: boolean;
  salvoEm: number | null;
  historico: Passo[];
  futuro: Passo[];
  sincronia: Sincronia;
  carregar: () => Promise<void>;
  aplicar: (transformar: (planner: Planner) => Planner, opcoes?: OpcoesDeAplicacao) => void;
  substituir: (planner: Planner, motivo?: string) => void;
  desfazer: () => void;
  refazer: () => void;
  definirChaveDeSincronia: (chave: string | null) => void;
  marcarSincronia: (parcial: Partial<Sincronia>) => void;
  /** Estado que veio do servidor já mesclado: entra sem histórico e sem recarimbar. */
  aplicarRemoto: (planner: Planner) => void;
}

let ultimaFusao: { chave: string; quando: number } | null = null;

export const usePlannerStore = create<EstadoDoPlanner>((definir, pegar) => {
  const gravar = (planner: Planner) =>
    agendarGravacao(planner, () => definir({ salvando: false, salvoEm: Date.now() }));

  return {
    planner: criarPlanner(),
    carregado: false,
    salvando: false,
    salvoEm: null,
    historico: [],
    futuro: [],
    sincronia: { chave: null, estado: "desligada", em: null },

    carregar: async () => {
      if (pegar().carregado) return;
      const guardado = await carregarPlanner();
      const chave = lerChaveGuardada();
      definir({
        planner: guardado ? normalizarPlanner(guardado) : criarPlanner(),
        carregado: true,
        sincronia: {
          chave,
          estado: chave ? "ociosa" : "desligada",
          em: null,
        },
      });
    },

    aplicar: (transformar, opcoes) => {
      const { planner, historico } = pegar();
      const bruto = transformar(planner);
      if (bruto === planner) return;
      // Carimbar aqui, num lugar só, é o que permite mesclar dois aparelhos
      // depois sem que nenhuma função de domínio precise saber que horas são.
      const proximo = carimbarMudancas(planner, bruto);

      let novoHistorico = historico;
      if (!opcoes?.semHistorico) {
        const agora = Date.now();
        const ultimo = historico[historico.length - 1];
        const funde =
          ultimo !== undefined &&
          opcoes?.fundir !== undefined &&
          ultimaFusao?.chave === opcoes.fundir &&
          agora - ultimaFusao.quando < JANELA_DE_FUSAO_MS;

        ultimaFusao = opcoes?.fundir ? { chave: opcoes.fundir, quando: agora } : null;
        novoHistorico = funde
          ? [...historico.slice(0, -1), { antes: ultimo.antes, depois: proximo }]
          : [...historico, { antes: planner, depois: proximo }].slice(-LIMITE_HISTORICO);
      }

      definir({ planner: proximo, historico: novoHistorico, futuro: opcoes?.semHistorico ? pegar().futuro : [], salvando: true });
      gravar(proximo);
    },

    substituir: (planner) => {
      const atual = pegar();
      const proximo = carimbarMudancas(atual.planner, normalizarPlanner(planner));
      definir({
        planner: proximo,
        historico: [...atual.historico, { antes: atual.planner, depois: proximo }].slice(-LIMITE_HISTORICO),
        futuro: [],
        salvando: true,
      });
      gravar(proximo);
    },

    definirChaveDeSincronia: (chave) => {
      guardarChave(chave);
      definir({
        sincronia: {
          chave,
          estado: chave ? "ociosa" : "desligada",
          em: null,
        },
      });
    },

    marcarSincronia: (parcial) => {
      definir({ sincronia: { ...pegar().sincronia, ...parcial } });
    },

    aplicarRemoto: (planner) => {
      ultimaFusao = null;
      definir({ planner, salvando: true });
      gravar(planner);
    },

    desfazer: () => {
      const { historico, planner, futuro } = pegar();
      const passo = historico[historico.length - 1];
      if (!passo) return;
      ultimaFusao = null;
      const proximo = carimbarMudancas(planner, reverter(planner, passo.depois, passo.antes));
      definir({
        planner: proximo,
        historico: historico.slice(0, -1),
        futuro: [...futuro, passo],
        salvando: true,
      });
      gravar(proximo);
    },

    refazer: () => {
      const { historico, planner, futuro } = pegar();
      const passo = futuro[futuro.length - 1];
      if (!passo) return;
      ultimaFusao = null;
      const proximo = carimbarMudancas(planner, reverter(planner, passo.antes, passo.depois));
      definir({
        planner: proximo,
        historico: [...historico, passo].slice(-LIMITE_HISTORICO),
        futuro: futuro.slice(0, -1),
        salvando: true,
      });
      gravar(proximo);
    },
  };
});
