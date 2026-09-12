/**
 * A álgebra dos blocos dentro de um dia.
 *
 * Na planilha, um bloco é um conjunto de células mescladas na vertical: ele
 * ocupa faixas inteiras de horário e nunca invade o vizinho. Aqui vale o mesmo:
 * todo bloco encaixa nas bordas do preset e dois blocos da mesma coluna
 * (diário ou alternativo) jamais se sobrepõem — quando um movimento pediria
 * sobreposição, o bloco é aparado no espaço livre em vez de recusar a ação, que
 * é o que a pessoa espera ao arrastar.
 *
 * Tudo aqui é função pura no nível do DIA. O que precisa mexer na semana
 * (adiados, diário de outro dia) mora em planner.ts.
 */

import type { Bloco, Dia, Faixa, Minutos, Tinta } from "./tipos";
import { type FaixaHoraria, encaixarIntervalo, fimDaGrade, inicioDaGrade } from "./horarios";
import { novoId } from "./id";

export function blocosDaFaixa(dia: Dia, faixa: Faixa): Bloco[] {
  return dia.blocos.filter((b) => b.faixa === faixa).sort((a, b) => a.inicio - b.inicio);
}

export function acharBloco(dia: Dia, id: string): Bloco | undefined {
  return dia.blocos.find((b) => b.id === id);
}

/** O bloco que cobre este minuto nesta coluna, se houver. */
export function blocoNoMinuto(dia: Dia, faixa: Faixa, minuto: Minutos): Bloco | undefined {
  return dia.blocos.find((b) => b.faixa === faixa && minuto >= b.inicio && minuto < b.fim);
}

/**
 * Apara [inicio, fim) no espaço livre da coluna a partir de `inicio`.
 * Devolve null quando nem uma faixa cabe (o início já está ocupado).
 */
export function espacoLivre(
  dia: Dia,
  faixa: Faixa,
  inicio: Minutos,
  fim: Minutos,
  ignorarId?: string,
): { inicio: Minutos; fim: Minutos } | null {
  const outros = blocosDaFaixa(dia, faixa).filter((b) => b.id !== ignorarId);
  if (outros.some((b) => inicio >= b.inicio && inicio < b.fim)) return null;

  let limite = fim;
  for (const b of outros) {
    if (b.inicio >= inicio && b.inicio < limite) limite = b.inicio;
  }
  return limite > inicio ? { inicio, fim: limite } : null;
}

/** Os limites livres em volta de um bloco (para redimensionar sem invadir vizinhos). */
function limitesDoBloco(
  dia: Dia,
  bloco: Bloco,
  faixas: readonly FaixaHoraria[],
): { minimo: Minutos; maximo: Minutos } {
  const outros = blocosDaFaixa(dia, bloco.faixa).filter((b) => b.id !== bloco.id);
  let minimo = inicioDaGrade(faixas);
  let maximo = fimDaGrade(faixas);
  for (const b of outros) {
    if (b.fim <= bloco.inicio) minimo = Math.max(minimo, b.fim);
    if (b.inicio >= bloco.fim) maximo = Math.min(maximo, b.inicio);
  }
  return { minimo, maximo };
}

function comBlocos(dia: Dia, blocos: Bloco[]): Dia {
  return { ...dia, blocos };
}

export interface NovoBloco {
  faixa: Faixa;
  inicio: Minutos;
  fim: Minutos;
  texto?: string;
  tinta?: Tinta;
}

/** Insere respeitando o espaço livre. Devolve null quando não há onde caber. */
export function inserirBloco(
  dia: Dia,
  novo: NovoBloco,
  faixas: readonly FaixaHoraria[],
): { dia: Dia; bloco: Bloco } | null {
  const encaixado = encaixarIntervalo(faixas, novo.inicio, novo.fim);
  const livre = espacoLivre(dia, novo.faixa, encaixado.inicio, encaixado.fim);
  if (!livre) return null;

  const bloco: Bloco = {
    id: novoId("blo"),
    faixa: novo.faixa,
    inicio: livre.inicio,
    fim: livre.fim,
    texto: novo.texto ?? "",
    ...(novo.tinta ? { tinta: novo.tinta } : {}),
  };
  return { dia: comBlocos(dia, [...dia.blocos, bloco]), bloco };
}

/**
 * Move o bloco para outro início (e opcionalmente outra coluna), mantendo a
 * duração quando ela couber e encurtando quando não couber.
 */
export function moverBloco(
  dia: Dia,
  id: string,
  destino: { faixa?: Faixa; inicio: Minutos },
  faixas: readonly FaixaHoraria[],
): Dia {
  const bloco = acharBloco(dia, id);
  if (!bloco) return dia;

  const faixa = destino.faixa ?? bloco.faixa;
  const duracao = bloco.fim - bloco.inicio;
  const encaixado = encaixarIntervalo(faixas, destino.inicio, destino.inicio + duracao);
  const livre = espacoLivre(dia, faixa, encaixado.inicio, encaixado.fim, id);
  if (!livre) return dia;

  return comBlocos(
    dia,
    dia.blocos.map((b) => (b.id === id ? { ...b, faixa, inicio: livre.inicio, fim: livre.fim } : b)),
  );
}

/** Redimensiona pelas bordas, aparando nos vizinhos e nos limites da grade. */
export function redimensionarBloco(
  dia: Dia,
  id: string,
  alvo: { inicio?: Minutos; fim?: Minutos },
  faixas: readonly FaixaHoraria[],
): Dia {
  const bloco = acharBloco(dia, id);
  if (!bloco) return dia;

  const { minimo, maximo } = limitesDoBloco(dia, bloco, faixas);
  const pedido = encaixarIntervalo(faixas, alvo.inicio ?? bloco.inicio, alvo.fim ?? bloco.fim);
  const inicio = Math.max(pedido.inicio, minimo);
  const fim = Math.min(pedido.fim, maximo);
  if (fim <= inicio) return dia;

  return comBlocos(dia, dia.blocos.map((b) => (b.id === id ? { ...b, inicio, fim } : b)));
}

export function definirTextoDoBloco(dia: Dia, id: string, texto: string): Dia {
  return comBlocos(dia, dia.blocos.map((b) => (b.id === id ? { ...b, texto } : b)));
}

export function definirTintaDoBloco(dia: Dia, id: string, tinta: Tinta | undefined): Dia {
  return comBlocos(
    dia,
    dia.blocos.map((b) => {
      if (b.id !== id) return b;
      const { tinta: _antiga, ...resto } = b;
      return tinta ? { ...resto, tinta } : resto;
    }),
  );
}

export function apagarBloco(dia: Dia, id: string): Dia {
  return comBlocos(dia, dia.blocos.filter((b) => b.id !== id));
}

/** Um bloco vazio não vale nada na grade: some sozinho quando perde o texto. */
export function limparBlocosVazios(dia: Dia): Dia {
  return comBlocos(dia, dia.blocos.filter((b) => b.texto.trim() !== ""));
}

const MARCA_NAO_FIZ = " — não fiz";

/**
 * Escreve no diário a linha que a pessoa escrevia à mão na planilha:
 * "lavar a louça — não fiz: saiu do meu horário".
 *
 * Reescreve a linha do mesmo bloco em vez de empilhar outra, e some com ela
 * quando o bloco deixa de estar marcado — mas nunca mexe no resto do texto, que
 * é do usuário.
 */
export function sincronizarLinhaDoDiario(
  diario: string,
  textoDoBloco: string,
  motivo: string | null,
): string {
  const alvo = textoDoBloco.trim();
  if (!alvo) return diario;

  const prefixo = `${alvo}${MARCA_NAO_FIZ}`;
  const linhas = diario.split("\n");
  const indice = linhas.findIndex((l) => l.trim().startsWith(prefixo));

  if (motivo === null) {
    if (indice < 0) return diario;
    linhas.splice(indice, 1);
    return linhas.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  const limpo = motivo.trim();
  const linha = limpo ? `${prefixo}: ${limpo}` : prefixo;
  if (indice >= 0) {
    linhas[indice] = linha;
    return linhas.join("\n");
  }
  return diario.trim() ? `${diario.replace(/\s+$/, "")}\n${linha}` : linha;
}
