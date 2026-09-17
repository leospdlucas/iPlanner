/**
 * Datas do planner, sempre em fuso local e sem hora.
 *
 * A semana vai de segunda a domingo (a ordem das abas da planilha) e é
 * identificada pela data ISO da segunda-feira. O mês de uma semana é o mês da
 * quinta-feira (regra ISO), para que uma semana que atravessa a virada do mês
 * conte para um mês só — é isso que faz a soma dos indicadores mensais fechar.
 */

import { ptBR } from "date-fns/locale";
import { format, parse } from "date-fns";

import { VIRADA_DO_DIA } from "./horarios";
import type { DataISO, DiaDaSemanaISO, MesId, SemanaId } from "./tipos";

export const SLUGS_DIAS = [
  "segunda",
  "terca",
  "quarta",
  "quinta",
  "sexta",
  "sabado",
  "domingo",
] as const;

export type SlugDia = (typeof SLUGS_DIAS)[number];

/** Rótulos curtos das abas, na ordem da planilha. */
export const ABREVIACOES_DIAS: Record<SlugDia, string> = {
  segunda: "Seg",
  terca: "Ter",
  quarta: "Qua",
  quinta: "Qui",
  sexta: "Sex",
  sabado: "Sáb",
  domingo: "Dom",
};

/** Nome da aba correspondente na planilha. */
export const NOMES_ABAS_DIAS: Record<SlugDia, string> = {
  segunda: "Segunda",
  terca: "Terça",
  quarta: "Quarta",
  quinta: "Quinta",
  sexta: "Sexta",
  sabado: "Sábado",
  domingo: "Domingo",
};

const RE_DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Converte "2020-05-07" em Date à meia-noite local (sem surpresa de fuso). */
export function deISO(data: DataISO): Date {
  const m = RE_DATA_ISO.exec(data);
  if (!m) throw new Error(`Data ISO inválida: ${data}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function paraISO(data: Date): DataISO {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function ehDataISO(valor: string): boolean {
  if (!RE_DATA_ISO.test(valor)) return false;
  const d = deISO(valor);
  return paraISO(d) === valor;
}

/** A data do calendário. Para "o dia que a pessoa está vivendo", use diaEmCurso. */
export function hojeISO(agora: Date = new Date()): DataISO {
  return paraISO(agora);
}

/**
 * O dia do planner: das 04h às 04h. À 01h da madrugada de sábado ainda é
 * sexta — é a sexta que abre ao tocar em "Hoje", é nela que a linha do agora
 * aparece e é nela que o diário daquela noite é escrito.
 */
export function diaEmCurso(agora: Date = new Date()): DataISO {
  const minutos = agora.getHours() * 60 + agora.getMinutes();
  const data = paraISO(agora);
  return minutos < VIRADA_DO_DIA ? somarDias(data, -1) : data;
}

export function somarDias(data: DataISO, dias: number): DataISO {
  const d = deISO(data);
  d.setDate(d.getDate() + dias);
  return paraISO(d);
}

function emUTC(data: DataISO): number {
  const [ano, mes, dia] = data.split("-").map(Number) as [number, number, number];
  return Date.UTC(ano, mes - 1, dia);
}

/**
 * Quantos dias de `de` até `ate` (negativo se `ate` vem antes). Em UTC de
 * propósito: com horário de verão um dia local pode ter 23 ou 25 horas.
 */
export function diasEntre(de: DataISO, ate: DataISO): number {
  return Math.round((emUTC(ate) - emUTC(de)) / 86_400_000);
}

/** Meses de calendário entre as duas datas (só ano e mês contam). */
export function mesesEntre(de: DataISO, ate: DataISO): number {
  const [anoDe, mesDe] = de.split("-").map(Number) as [number, number];
  const [anoAte, mesAte] = ate.split("-").map(Number) as [number, number];
  return (anoAte - anoDe) * 12 + (mesAte - mesDe);
}

/** 28 a 31. */
export function ultimoDiaDoMes(data: DataISO): number {
  const [ano, mes] = data.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** 1 = segunda … 7 = domingo. */
export function diaDaSemanaISO(data: DataISO): DiaDaSemanaISO {
  const js = deISO(data).getDay(); // 0 = domingo
  return ((js + 6) % 7 + 1) as DiaDaSemanaISO;
}

/** A segunda-feira da semana de `data`. */
export function semanaIdDe(data: DataISO | Date): SemanaId {
  const iso = typeof data === "string" ? data : paraISO(data);
  return somarDias(iso, -(diaDaSemanaISO(iso) - 1));
}

/** As 7 datas da semana, de segunda a domingo. */
export function diasDaSemana(semana: SemanaId): DataISO[] {
  return Array.from({ length: 7 }, (_, i) => somarDias(semana, i));
}

export function somarSemanas(semana: SemanaId, quantidade: number): SemanaId {
  return somarDias(semana, quantidade * 7);
}

export function slugDoDia(data: DataISO): SlugDia {
  return SLUGS_DIAS[diaDaSemanaISO(data) - 1]!;
}

export function dataDoSlug(semana: SemanaId, slug: SlugDia): DataISO {
  return somarDias(semana, SLUGS_DIAS.indexOf(slug));
}

/** Mês da semana: o mês da quinta-feira (regra ISO). */
export function mesDaSemana(semana: SemanaId): MesId {
  return mesDaData(somarDias(semana, 3));
}

export function mesDaData(data: DataISO): MesId {
  return data.slice(0, 7);
}

/** Todas as semanas (ids) cujo mês ISO é este, em ordem. */
export function semanasDoMes(mes: MesId): SemanaId[] {
  const [ano, mesNumero] = mes.split("-").map(Number) as [number, number];
  const primeiroDia = paraISO(new Date(ano, mesNumero - 1, 1));
  const ultimoDia = paraISO(new Date(ano, mesNumero, 0));

  const semanas: SemanaId[] = [];
  let atual = semanaIdDe(primeiroDia);
  const limite = semanaIdDe(ultimoDia);
  while (atual <= limite) {
    if (mesDaSemana(atual) === mes) semanas.push(atual);
    atual = somarSemanas(atual, 1);
  }
  return semanas;
}

/** "07/05/2020" */
export function formatarDataBR(data: DataISO): string {
  return format(deISO(data), "dd/MM/yyyy");
}

/** "07/05" */
export function formatarDiaMes(data: DataISO): string {
  return format(deISO(data), "dd/MM");
}

/** "Quinta-feira" */
export function nomeDoDiaDaSemana(data: DataISO): string {
  const nome = format(deISO(data), "EEEE", { locale: ptBR });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/** "Maio" */
export function nomeDoMes(mes: MesId): string {
  const nome = format(deISO(`${mes}-01`), "MMMM", { locale: ptBR });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/** "Maio 2020" */
export function nomeDoMesComAno(mes: MesId): string {
  return `${nomeDoMes(mes)} ${mes.slice(0, 4)}`;
}

/** "04 – 10 mai 2020" (ou "29 abr – 05 mai 2020" quando a semana vira o mês). */
export function intervaloDaSemana(semana: SemanaId): string {
  const inicio = deISO(semana);
  const fim = deISO(somarDias(semana, 6));
  const mesInicio = format(inicio, "MMM", { locale: ptBR }).replace(".", "");
  const mesFim = format(fim, "MMM", { locale: ptBR }).replace(".", "");
  const ano = format(fim, "yyyy");
  if (mesInicio === mesFim && inicio.getFullYear() === fim.getFullYear()) {
    return `${format(inicio, "dd")} – ${format(fim, "dd")} ${mesFim} ${ano}`;
  }
  return `${format(inicio, "dd")} ${mesInicio} – ${format(fim, "dd")} ${mesFim} ${ano}`;
}

/** "04/05 – 10/05" — como o cabeçalho "Primeira Semana"/"Última Semana". */
export function intervaloCurtoDaSemana(semana: SemanaId): string {
  return `${formatarDiaMes(semana)} – ${formatarDiaMes(somarDias(semana, 6))}`;
}

/** Lê "07/05/2020" (o formato digitado na planilha) e devolve DataISO. */
export function lerDataBR(texto: string): DataISO | null {
  const limpo = texto.trim();
  const m = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(limpo);
  if (!m) return null;
  const ano = Number(m[3]!.length === 2 ? `20${m[3]}` : m[3]);
  const data = parse(`${m[1]!.padStart(2, "0")}/${m[2]!.padStart(2, "0")}/${ano}`, "dd/MM/yyyy", new Date());
  if (Number.isNaN(data.getTime())) return null;
  return paraISO(data);
}
