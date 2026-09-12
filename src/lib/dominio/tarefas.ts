/**
 * A "Lista de tarefas" da aba de metas.
 *
 * Na planilha, as seis primeiras linhas de "O quê?" eram fórmulas (=B6 … =B11)
 * que copiavam os "Compromissos para nos concentrar" — e mostravam 0 quando o
 * compromisso estava vazio. Aqui o espelho é de verdade: todo compromisso
 * escrito aparece no topo da lista, sem nunca mostrar zero, e as outras colunas
 * (Como? Quando? Com quem?) continuam editáveis e ficam guardadas ligadas ao
 * compromisso, para não sumirem quando o texto do compromisso muda.
 */

import type { Planner, Semana, SemanaId, Tarefa } from "./tipos";
import { novoId } from "./id";

export interface LinhaDeTarefa {
  /** Id da linha na interface: o da tarefa, ou o do compromisso espelhado. */
  chave: string;
  oQue: string;
  como: string;
  quando: string;
  comQuem: string;
  feito: boolean;
  /** Veio de um compromisso (a coluna "O quê?" se edita do outro lado). */
  espelhada: boolean;
  compromissoId?: string;
}

/** As colunas que a pessoa preenche na lista de tarefas. */
export type CampoLivre = "como" | "quando" | "comQuem";

function tarefaDoCompromisso(semana: Semana, compromissoId: string): Tarefa | undefined {
  return semana.tarefas.find((t) => t.compromissoId === compromissoId);
}

export function linhasDeTarefas(semana: Semana): LinhaDeTarefa[] {
  const espelhadas: LinhaDeTarefa[] = semana.compromissos
    .filter((c) => c.texto.trim() !== "")
    .map((c) => {
      const guardada = tarefaDoCompromisso(semana, c.id);
      return {
        chave: `compromisso:${c.id}`,
        oQue: c.texto,
        como: guardada?.como ?? "",
        quando: guardada?.quando ?? "",
        comQuem: guardada?.comQuem ?? "",
        feito: guardada?.feito ?? c.estado === "realizado",
        espelhada: true,
        compromissoId: c.id,
      };
    });

  const livres: LinhaDeTarefa[] = semana.tarefas
    .filter((t) => !t.compromissoId)
    .map((t) => ({
      chave: t.id,
      oQue: t.oQue,
      como: t.como,
      quando: t.quando,
      comQuem: t.comQuem,
      feito: t.feito,
      espelhada: false,
    }));

  return [...espelhadas, ...livres];
}

function tarefaVazia(): Tarefa {
  return { id: novoId("tar"), oQue: "", como: "", quando: "", comQuem: "", feito: false };
}

function comTarefas(semana: Semana, tarefas: Tarefa[]): Semana {
  return { ...semana, tarefas };
}

/**
 * Grava um campo da linha. Para uma linha espelhada, a tarefa de apoio é criada
 * na hora em que a pessoa escreve a primeira coisa nela.
 */
export function definirCampoDaLinha(
  semana: Semana,
  chave: string,
  campo: CampoLivre | "oQue" | "feito",
  valor: string | boolean,
): Semana {
  if (chave.startsWith("compromisso:")) {
    const compromissoId = chave.slice("compromisso:".length);
    if (campo === "oQue") return semana; // o texto é do compromisso, editado do outro lado

    const existente = tarefaDoCompromisso(semana, compromissoId);
    if (existente) {
      return comTarefas(
        semana,
        semana.tarefas.map((t) => (t.id === existente.id ? { ...t, [campo]: valor } : t)),
      );
    }
    return comTarefas(semana, [
      ...semana.tarefas,
      { ...tarefaVazia(), compromissoId, [campo]: valor },
    ]);
  }

  return comTarefas(
    semana,
    semana.tarefas.map((t) => (t.id === chave ? { ...t, [campo]: valor } : t)),
  );
}

export function adicionarTarefa(semana: Semana, oQue = ""): Semana {
  return comTarefas(semana, [...semana.tarefas, { ...tarefaVazia(), oQue }]);
}

export function removerTarefa(semana: Semana, id: string): Semana {
  return comTarefas(semana, semana.tarefas.filter((t) => t.id !== id));
}

/** Some com as tarefas de apoio que perderam o compromisso e ficaram vazias. */
export function podarTarefas(semana: Semana): Semana {
  const idsDeCompromissos = new Set(semana.compromissos.map((c) => c.id));
  return comTarefas(
    semana,
    semana.tarefas.filter((t) => {
      if (!t.compromissoId) return true;
      if (idsDeCompromissos.has(t.compromissoId)) return true;
      return false;
    }),
  );
}

export function planejamentoDaSemana(planner: Planner, semanaId: SemanaId): LinhaDeTarefa[] {
  const semana = planner.semanas[semanaId];
  return semana ? linhasDeTarefas(semana) : [];
}
