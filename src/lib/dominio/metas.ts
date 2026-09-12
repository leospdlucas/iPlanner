/**
 * As listas da aba "Metas Semanais e Mensais": compromissos, metas e planos,
 * compromissos adiados e outras metas.
 *
 * Funções no nível da SEMANA (o store cuida de encaixar no planner). Marcar um
 * compromisso como adiado abre a linha correspondente em "Compromissos
 * Adiados" — na planilha isso era recopiar o texto à mão, e por isso a lista
 * quase sempre ficava desatualizada.
 */

import type { Adiado, Compromisso, EstadoCompromisso, Linha, Semana } from "./tipos";
import { novoId } from "./id";
import { podarTarefas } from "./tarefas";

export type ListaDeLinhas = "metasEPlanos" | "outrasMetas";

/* ----------------------------------------------------- compromissos (foco) */

export function adicionarCompromisso(semana: Semana, texto = ""): Semana {
  const compromisso: Compromisso = { id: novoId("com"), texto, estado: "aberto" };
  return { ...semana, compromissos: [...semana.compromissos, compromisso] };
}

export function definirTextoDoCompromisso(semana: Semana, id: string, texto: string): Semana {
  const compromissos = semana.compromissos.map((c) => (c.id === id ? { ...c, texto } : c));
  // O adiado que nasceu deste compromisso acompanha a mudança de texto.
  const adiados = semana.adiados.map((a) => (a.compromissoId === id ? { ...a, texto } : a));
  return { ...semana, compromissos, adiados };
}

export function definirEstadoDoCompromisso(
  semana: Semana,
  id: string,
  estado: EstadoCompromisso,
): Semana {
  const compromisso = semana.compromissos.find((c) => c.id === id);
  if (!compromisso) return semana;

  const compromissos = semana.compromissos.map((c) => (c.id === id ? { ...c, estado } : c));
  const semOAntigo = semana.adiados.filter((a) => a.compromissoId !== id);

  if (estado !== "adiado") return { ...semana, compromissos, adiados: semOAntigo };

  const adiado: Adiado = {
    id: novoId("adi"),
    texto: compromisso.texto,
    prazo: null,
    resolvido: false,
    compromissoId: id,
  };
  return { ...semana, compromissos, adiados: [...semOAntigo, adiado] };
}

export function removerCompromisso(semana: Semana, id: string): Semana {
  const sem = {
    ...semana,
    compromissos: semana.compromissos.filter((c) => c.id !== id),
    adiados: semana.adiados.filter((a) => a.compromissoId !== id),
  };
  return podarTarefas(sem);
}

/* ------------------------------------ listas simples (metas, outras metas) */

export function adicionarLinha(semana: Semana, lista: ListaDeLinhas, texto = ""): Semana {
  const linha: Linha = { id: novoId("lin"), texto };
  return { ...semana, [lista]: [...semana[lista], linha] };
}

export function definirLinha(
  semana: Semana,
  lista: ListaDeLinhas,
  id: string,
  campos: Partial<Linha>,
): Semana {
  return {
    ...semana,
    [lista]: semana[lista].map((l) => (l.id === id ? { ...l, ...campos } : l)),
  };
}

export function removerLinha(semana: Semana, lista: ListaDeLinhas, id: string): Semana {
  return { ...semana, [lista]: semana[lista].filter((l) => l.id !== id) };
}

/* ---------------------------------------------------- compromissos adiados */

export function adicionarAdiado(semana: Semana, texto = ""): Semana {
  const adiado: Adiado = { id: novoId("adi"), texto, prazo: null, resolvido: false };
  return { ...semana, adiados: [...semana.adiados, adiado] };
}

export function definirAdiado(semana: Semana, id: string, campos: Partial<Adiado>): Semana {
  return { ...semana, adiados: semana.adiados.map((a) => (a.id === id ? { ...a, ...campos } : a)) };
}

/**
 * Resolver um adiado que veio de um compromisso devolve o compromisso ao
 * estado "realizado": é o mesmo fato visto de dois lugares.
 */
export function alternarAdiadoResolvido(semana: Semana, id: string): Semana {
  const adiado = semana.adiados.find((a) => a.id === id);
  if (!adiado) return semana;
  const resolvido = !adiado.resolvido;

  const adiados = semana.adiados.map((a) => (a.id === id ? { ...a, resolvido } : a));
  if (!adiado.compromissoId) return { ...semana, adiados };

  const compromissos = semana.compromissos.map((c) =>
    c.id === adiado.compromissoId ? { ...c, estado: resolvido ? "realizado" : "adiado" } : c,
  ) as Compromisso[];
  return { ...semana, adiados, compromissos };
}

export function removerAdiado(semana: Semana, id: string): Semana {
  return { ...semana, adiados: semana.adiados.filter((a) => a.id !== id) };
}

/* -------------------------------------------------------------- cabeçalho */

export function definirCabecalho(
  semana: Semana,
  campo: keyof Semana["cabecalho"],
  valor: string,
): Semana {
  const limpo = valor.trim();
  const cabecalho = { ...semana.cabecalho };
  if (limpo) cabecalho[campo] = valor;
  else delete cabecalho[campo];
  return { ...semana, cabecalho };
}

/** Garante ao menos `minimo` linhas pautadas na lista (o papel nunca acaba). */
export function completarLinhas<T>(itens: T[], minimo: number): (T | null)[] {
  const faltam = Math.max(0, minimo - itens.length);
  return [...itens, ...Array.from({ length: faltam }, () => null)];
}
