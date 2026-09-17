/**
 * O Diário relido: a semana, o mês e tudo o que já foi escrito.
 *
 * Nada aqui é guardado. O compilado é montado na hora a partir das páginas
 * "Anotações / Diário" de cada dia, dos títulos dos dias e das avaliações das
 * semanas — assim corrigir a quinta-feira corrige também a semana, o mês e o
 * sumário, e não existe cópia para ficar desatualizada.
 *
 * As linhas que o app escreve sozinho quando um bloco é marcado como "não fiz"
 * ("lavar a louça — não fiz: saiu do meu horário") são tiradas do texto corrido
 * e reunidas à parte, com o motivo. No papel elas se misturavam com o resto; na
 * releitura elas atrapalhariam a leitura do dia.
 */

import {
  deISO,
  diasDaSemana,
  formatarDataBR,
  mesDaSemana,
  nomeDoDiaDaSemana,
  nomeDoMesComAno,
  semanaIdDe,
  semanasDoMes,
  slugDoDia,
  somarSemanas,
  ABREVIACOES_DIAS,
} from "./datas";
import type { Bloco, DataISO, Dia, EstadoCompromisso, MesId, Planner, SemanaId } from "./tipos";

const MARCA_NAO_FIZ = " — não fiz";

export interface NaoFiz {
  texto: string;
  motivo?: string;
}

export interface FolhaDoDia {
  data: DataISO;
  titulo: string;
  /** O que a pessoa escreveu, sem as linhas automáticas de "não fiz". */
  texto: string;
  naoFiz: NaoFiz[];
  adiados: string[];
  feitos: number;
  planejados: number;
  /** Tem título ou texto próprio. */
  escrito: boolean;
}

export interface ReleituraDaSemana {
  semanaId: SemanaId;
  /** Só até o dia em curso: amanhã ainda não aconteceu. */
  dias: FolhaDoDia[];
  avaliacao: string;
  diasEscritos: number;
  compromissos: { texto: string; estado: EstadoCompromisso }[];
}

/** Os blocos de um dia como a releitura os vê. Recebido de fora para incluir as recorrências. */
export type BlocosDoDia = (planner: Planner, data: DataISO) => Bloco[];

const blocosGravados: BlocosDoDia = (planner, data) =>
  planner.semanas[semanaIdDe(data)]?.dias[data]?.blocos ?? [];

function ehLinhaDeNaoFiz(linha: string, blocos: Bloco[]): boolean {
  const limpa = linha.trim();
  return blocos.some(
    (b) => b.estado === "nao-feito" && b.texto.trim() && limpa.startsWith(`${b.texto.trim()}${MARCA_NAO_FIZ}`),
  );
}

/** Separa o texto próprio do dia das linhas automáticas e junta o que foi marcado. */
export function separarRegistro(dia: Dia | undefined, data: DataISO, blocos: Bloco[] = dia?.blocos ?? []): FolhaDoDia {
  const bruto = dia?.diario ?? "";
  const texto = bruto
    .split("\n")
    .filter((linha) => !ehLinhaDeNaoFiz(linha, blocos))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const titulo = (dia?.titulo ?? "").trim();

  return {
    data,
    titulo,
    texto,
    naoFiz: blocos
      .filter((b) => b.estado === "nao-feito" && b.texto.trim())
      .sort((a, b) => a.inicio - b.inicio)
      .map((b) => (b.motivo ? { texto: b.texto.trim(), motivo: b.motivo } : { texto: b.texto.trim() })),
    adiados: blocos
      .filter((b) => b.estado === "adiado" && b.texto.trim())
      .sort((a, b) => a.inicio - b.inicio)
      .map((b) => b.texto.trim()),
    feitos: blocos.filter((b) => b.estado === "feito").length,
    planejados: blocos.filter((b) => b.texto.trim()).length,
    escrito: Boolean(titulo || texto),
  };
}

export function releituraDaSemana(
  planner: Planner,
  semanaId: SemanaId,
  hoje: DataISO,
  blocosDe: BlocosDoDia = blocosGravados,
): ReleituraDaSemana {
  const semana = planner.semanas[semanaId];
  const dias = diasDaSemana(semanaId)
    .filter((data) => data <= hoje)
    .map((data) => separarRegistro(semana?.dias[data], data, blocosDe(planner, data)));

  return {
    semanaId,
    dias,
    avaliacao: (semana?.avaliacao ?? "").trim(),
    diasEscritos: dias.filter((d) => d.escrito).length,
    compromissos: (semana?.compromissos ?? [])
      .filter((c) => c.texto.trim())
      .map((c) => ({ texto: c.texto.trim(), estado: c.estado })),
  };
}

/** As semanas do mês pela regra da quinta-feira — a mesma dos indicadores mensais. */
export function releituraDoMes(
  planner: Planner,
  mes: MesId,
  hoje: DataISO,
  blocosDe: BlocosDoDia = blocosGravados,
): ReleituraDaSemana[] {
  return semanasDoMes(mes)
    .filter((semanaId) => semanaId <= hoje)
    .map((semanaId) => releituraDaSemana(planner, semanaId, hoje, blocosDe));
}

export interface LinhaDoSumario {
  mes: MesId;
  diasEscritos: number;
  avaliacoes: number;
}

/** Um mês por linha, do mais recente ao mais antigo — só os que têm algo escrito. */
export function sumarioDoDiario(planner: Planner): LinhaDoSumario[] {
  const porMes = new Map<MesId, LinhaDoSumario>();
  const linha = (mes: MesId) => {
    let atual = porMes.get(mes);
    if (!atual) {
      atual = { mes, diasEscritos: 0, avaliacoes: 0 };
      porMes.set(mes, atual);
    }
    return atual;
  };

  for (const semana of Object.values(planner.semanas)) {
    const mes = mesDaSemana(semana.id);
    for (const dia of Object.values(semana.dias)) {
      if ((dia.titulo ?? "").trim() || textoProprio(dia).trim()) linha(mes).diasEscritos += 1;
    }
    if ((semana.avaliacao ?? "").trim()) linha(mes).avaliacoes += 1;
  }

  return [...porMes.values()].sort((a, b) => (a.mes < b.mes ? 1 : -1));
}

function textoProprio(dia: Dia): string {
  return dia.diario
    .split("\n")
    .filter((linha) => !ehLinhaDeNaoFiz(linha, dia.blocos))
    .join("\n");
}

/** Sem acento e sem maiúscula: "reuniao" acha "Reunião". Preserva o tamanho do texto. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export interface Achado {
  data: DataISO;
  semanaId: SemanaId;
  onde: "titulo" | "dia" | "avaliacao";
  antes: string;
  achado: string;
  depois: string;
}

const CONTEXTO = 48;

function trechos(original: string, termo: string): { antes: string; achado: string; depois: string }[] {
  // Normalizar pode mudar o tamanho (um "ã" vira "a" + til, e o til sai). Por isso
  // a busca anda em paralelo: índice do texto normalizado → índice do original.
  const mapa: number[] = [];
  let normalizado = "";
  for (let i = 0; i < original.length; i += 1) {
    const parte = normalizar(original[i]!);
    for (let j = 0; j < parte.length; j += 1) mapa.push(i);
    normalizado += parte;
  }
  mapa.push(original.length);

  const saida: { antes: string; achado: string; depois: string }[] = [];
  let desde = 0;
  while (saida.length < 3) {
    const posicao = normalizado.indexOf(termo, desde);
    if (posicao < 0) break;
    const inicio = mapa[posicao]!;
    const fim = mapa[posicao + termo.length] ?? original.length;
    const antes = original.slice(Math.max(0, inicio - CONTEXTO), inicio);
    const depois = original.slice(fim, fim + CONTEXTO);
    saida.push({
      antes: `${inicio > CONTEXTO ? "…" : ""}${antes.replace(/\s+/g, " ")}`,
      achado: original.slice(inicio, fim),
      depois: `${depois.replace(/\s+/g, " ")}${fim + CONTEXTO < original.length ? "…" : ""}`,
    });
    desde = posicao + Math.max(1, termo.length);
  }
  return saida;
}

/** Procura em títulos, diários e avaliações. Mais recentes primeiro. */
export function procurarNoDiario(planner: Planner, termoBruto: string, limite = 200): Achado[] {
  const termo = normalizar(termoBruto.trim());
  if (termo.length < 2) return [];

  const achados: Achado[] = [];
  const semanas = Object.values(planner.semanas).sort((a, b) => (a.id < b.id ? 1 : -1));

  for (const semana of semanas) {
    const dias = Object.values(semana.dias).sort((a, b) => (a.data < b.data ? 1 : -1));
    const domingo = diasDaSemana(semana.id)[6]!;

    for (const trecho of trechos(semana.avaliacao ?? "", termo)) {
      achados.push({ data: domingo, semanaId: semana.id, onde: "avaliacao", ...trecho });
    }
    for (const dia of dias) {
      for (const trecho of trechos(dia.titulo ?? "", termo)) {
        achados.push({ data: dia.data, semanaId: semana.id, onde: "titulo", ...trecho });
      }
      for (const trecho of trechos(dia.diario, termo)) {
        achados.push({ data: dia.data, semanaId: semana.id, onde: "dia", ...trecho });
      }
    }
    if (achados.length >= limite) break;
  }

  return achados.slice(0, limite);
}

/**
 * A semana que merece a ponta da fita: a mais recente já fechada, com algo
 * escrito, e ainda não relida. "Fechada" é quando o domingo já tem registro ou
 * quando o dia em curso já passou dela. Nunca acumula: se outra semana fechar
 * antes da leitura, a fita passa para ela.
 */
export function semanaParaReler(planner: Planner, hoje: DataISO): SemanaId | null {
  const atual = semanaIdDe(hoje);
  const domingoAtual = planner.semanas[atual]?.dias[diasDaSemana(atual)[6]!];
  const domingoEscrito = Boolean(
    domingoAtual && ((domingoAtual.titulo ?? "").trim() || textoProprio(domingoAtual).trim()),
  );
  const candidata = domingoEscrito ? atual : somarSemanas(atual, -1);

  const semana = planner.semanas[candidata];
  if (!semana) return null;
  const temEscrita =
    Boolean((semana.avaliacao ?? "").trim()) ||
    Object.values(semana.dias).some((d) => (d.titulo ?? "").trim() || textoProprio(d).trim());
  if (!temEscrita) return null;
  if (planner.diarioRelidoAte && planner.diarioRelidoAte >= candidata) return null;
  return candidata;
}

/** A última semana do mês? (para oferecer a releitura do mês no fim). */
export function ehUltimaSemanaDoMes(semanaId: SemanaId): boolean {
  const semanas = semanasDoMes(mesDaSemana(semanaId));
  return semanas[semanas.length - 1] === semanaId;
}

export function marcarComoRelida(planner: Planner, semanaId: SemanaId): Planner {
  if (planner.diarioRelidoAte && planner.diarioRelidoAte >= semanaId) return planner;
  return { ...planner, diarioRelidoAte: semanaId };
}

/* ------------------------------------------------------------ texto corrido */

function blocoDeTexto(folha: FolhaDoDia): string {
  const cabecalho = `${nomeDoDiaDaSemana(folha.data)}, ${formatarDataBR(folha.data)}${
    folha.titulo ? ` — ${folha.titulo}` : ""
  }`;
  const partes = [cabecalho];
  partes.push(folha.texto || "(sem registro)");
  if (folha.naoFiz.length > 0) {
    partes.push(
      folha.naoFiz.map((n) => `não fiz: ${n.texto}${n.motivo ? ` (${n.motivo})` : ""}`).join("\n"),
    );
  }
  if (folha.adiados.length > 0) partes.push(folha.adiados.map((a) => `adiado: ${a}`).join("\n"));
  return partes.join("\n\n");
}

function textoDaSemana(releitura: ReleituraDaSemana, comTitulo = true): string {
  const dias = diasDaSemana(releitura.semanaId);
  const partes: string[] = [];
  if (comTitulo) {
    partes.push(`Semana de ${formatarDataBR(dias[0]!)} a ${formatarDataBR(dias[6]!)}`);
  }
  if (releitura.avaliacao) partes.push(`Avaliação da semana\n\n${releitura.avaliacao}`);
  for (const folha of releitura.dias) partes.push(blocoDeTexto(folha));
  return partes.join("\n\n\n");
}

export type AlvoDoTexto = { semana: SemanaId } | { mes: MesId } | "tudo";

/** O .txt da semana, do mês ou de tudo — texto puro, UTF-8, para guardar ou imprimir. */
export function exportarTextoDoDiario(
  planner: Planner,
  alvo: AlvoDoTexto,
  hoje: DataISO,
  blocosDe: BlocosDoDia = blocosGravados,
): string {
  const nome = planner.perfil.nome.trim();
  const topo = `Diário${nome ? ` — ${nome}` : ""}`;

  if (alvo === "tudo") {
    const meses = sumarioDoDiario(planner)
      .map((l) => l.mes)
      .sort();
    const corpo = meses.map((mes) => {
      const semanas = releituraDoMes(planner, mes, hoje, blocosDe).filter(
        (s) => s.diasEscritos > 0 || s.avaliacao,
      );
      return `${nomeDoMesComAno(mes).toUpperCase()}\n\n\n${semanas.map((s) => textoDaSemana(s)).join("\n\n\n")}`;
    });
    return `${topo}\n\n\n${corpo.join("\n\n\n\n")}\n`;
  }

  if ("mes" in alvo) {
    const semanas = releituraDoMes(planner, alvo.mes, hoje, blocosDe);
    return `${topo}\n${nomeDoMesComAno(alvo.mes)}\n\n\n${semanas.map((s) => textoDaSemana(s)).join("\n\n\n")}\n`;
  }

  return `${topo}\n${textoDaSemana(releituraDaSemana(planner, alvo.semana, hoje, blocosDe))}\n`;
}

const ABREVIACAO_DO_MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** diario_seg_14Set_dom_20Set_Nome.txt · diario_Set2026_Nome.txt · diario_completo_Nome.txt */
export function nomeDoArquivoDoDiario(planner: Planner, alvo: AlvoDoTexto): string {
  const nome = planner.perfil.nome.trim().replace(/\s+/g, "-");
  const sufixo = nome ? `_${nome}` : "";
  if (alvo === "tudo") return `diario_completo${sufixo}.txt`;
  if ("mes" in alvo) {
    const [ano, mes] = alvo.mes.split("-");
    return `diario_${ABREVIACAO_DO_MES[Number(mes) - 1]}${ano}${sufixo}.txt`;
  }
  const dias = diasDaSemana(alvo.semana);
  const marca = (data: DataISO) => {
    const d = deISO(data);
    return `${ABREVIACOES_DIAS[slugDoDia(data)].toLowerCase()}_${d.getDate()}${ABREVIACAO_DO_MES[d.getMonth()]}`;
  };
  return `diario_${marca(dias[0]!)}_${marca(dias[6]!)}${sufixo}.txt`;
}
