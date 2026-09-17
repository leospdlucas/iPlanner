/**
 * Desfazer sobre o planner de agora, e não voltando a uma foto antiga.
 *
 * Voltar à foto de antes do passo apagaria o que chegou de outro aparelho
 * depois dele — e, recarimbado, esse apagamento iria para todos os aparelhos.
 * Aqui cada pedaço é decidido sozinho: se ainda está como o passo deixou, volta a
 * ser como era antes do passo; se mudou depois (por sincronia, por outra edição),
 * fica como está.
 *
 * Refazer é a mesma operação com os papéis trocados.
 *
 * Carimbos e lápides não são revertidos: quem os recalcula é o carimbo, olhando o
 * resultado — e é isso que faz o desfazer vencer na próxima sincronia.
 */

import { jsonCanonico } from "@/lib/sincronia/json";

type Objeto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Objeto {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
}

function ehListaComId(valor: unknown): valor is { id: string }[] {
  return (
    Array.isArray(valor) &&
    valor.every((item) => ehObjeto(item) && typeof (item as { id?: unknown }).id === "string")
  );
}

function ehChaveDeCarimbo(chave: string): boolean {
  return (
    chave === "atualizadoEm" ||
    chave.endsWith("AtualizadoEm") ||
    chave === "removidos" ||
    chave === "carimbos" ||
    chave === "em"
  );
}

function semCarimbos(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(semCarimbos);
  if (ehObjeto(valor)) {
    const saida: Objeto = {};
    for (const [chave, item] of Object.entries(valor)) {
      if (!ehChaveDeCarimbo(chave)) saida[chave] = semCarimbos(item);
    }
    return saida;
  }
  return valor;
}

function mesmoConteudo(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  return jsonCanonico(semCarimbos(a)) === jsonCanonico(semCarimbos(b));
}

function reverterLista(atual: { id: string }[], depois: { id: string }[], antes: { id: string }[]): unknown[] {
  const mapaDepois = new Map(depois.map((item) => [item.id, item]));
  const mapaAntes = new Map(antes.map((item) => [item.id, item]));
  const mapaAtual = new Map(atual.map((item) => [item.id, item]));
  const saida: unknown[] = [];

  for (const item of atual) {
    const d = mapaDepois.get(item.id);
    const b = mapaAntes.get(item.id);
    if (!d && !b) saida.push(item); // chegou depois do passo
    else if (d && !b) {
      // O passo criou; se ninguém mexeu desde então, some.
      if (!mesmoConteudo(item, d)) saida.push(item);
    } else if (!d && b) saida.push(item); // o passo tinha tirado, mas voltou por outro caminho
    else saida.push(reverter(item, d, b));
  }

  // O que o passo tirou e continua fora volta, perto de onde estava.
  antes.forEach((item, indice) => {
    if (mapaAtual.has(item.id) || mapaDepois.has(item.id)) return;
    saida.splice(Math.min(indice, saida.length), 0, item);
  });

  return saida;
}

export function reverter<T>(atual: T, depois: unknown, antes: unknown): T {
  if (depois === antes) return atual;
  if (atual === depois) return antes as T;

  if (ehListaComId(atual) && ehListaComId(depois) && ehListaComId(antes)) {
    return reverterLista(atual, depois, antes) as T;
  }

  if (ehObjeto(atual) && ehObjeto(depois) && ehObjeto(antes)) {
    const saida: Objeto = {};
    for (const chave of new Set([...Object.keys(atual), ...Object.keys(depois), ...Object.keys(antes)])) {
      const valor = ehChaveDeCarimbo(chave) ? atual[chave] : reverter(atual[chave], depois[chave], antes[chave]);
      if (valor !== undefined) saida[chave] = valor;
    }
    return saida as T;
  }

  // Valor simples (ou forma que mudou): só volta se ainda é o que o passo deixou.
  return (mesmoConteudo(atual, depois) ? antes : atual) as T;
}
