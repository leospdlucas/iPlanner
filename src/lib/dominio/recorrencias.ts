/**
 * Compromissos que se repetem ("Igreja", todo domingo às 10h).
 *
 * As ocorrências NÃO são gravadas dia a dia. Cada dia é montado na hora: os
 * blocos gravados daquele dia mais uma ocorrência por recorrência que acontece
 * nele — o "dia efetivo". Por isso mudar a série muda todos os dias seguintes
 * de uma vez, e o passado continua como foi (cada edição "deste dia em diante"
 * vira uma versão nova, que só vale a partir dali).
 *
 * O que é só de um dia fica gravado nele, com id determinístico
 * `${recorrencia}@${data}`:
 *   - o estado e o motivo (feito, não fiz, adiado) — sempre pessoais;
 *   - os campos que a pessoa mudou só ali (horário, texto, tinta), marcados em
 *     `sobrescreve`. O resto continua vindo da série.
 * Pular um dia é um `pulo` no dia, que nunca é apagado — só desligado.
 *
 * Toda edição de blocos passa por `atualizarDiaEfetivo`: as mesmas funções puras
 * de sempre (mover, redimensionar, texto, apagar, marcar) rodam sobre o dia
 * efetivo, e o resultado é decomposto de volta no que precisa ser gravado.
 */

import {
  diaDaSemanaISO,
  diasEntre,
  mesesEntre,
  semanaIdDe,
  somarDias,
  ultimoDiaDoMes,
} from "./datas";
import { FIM_DO_DIA, VIRADA_DO_DIA, encaixarIntervalo, faixasDoPreset, type FaixaHoraria } from "./horarios";
import { novoId } from "./id";
import { atualizarDia, atualizarSemana, criarDia, pegarDia } from "./planner";
import type {
  Bloco,
  DataISO,
  Dia,
  DiaDaSemanaISO,
  Faixa,
  Planner,
  Recorrencia,
  RegraDeRepeticao,
  Tinta,
  VersaoDaRecorrencia,
} from "./tipos";

export function idDaOcorrencia(recorrenciaId: string, data: DataISO): string {
  return `${recorrenciaId}@${data}`;
}

export function novoIdDeRecorrencia(): string {
  // Vai circular entre aparelhos (e um dia entre duas pessoas): nada de colisão.
  const aleatorio =
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : novoId("x");
  return `rec-${aleatorio}`;
}

/* ------------------------------------------------------------- validação */

function inteiroPositivo(valor: unknown): boolean {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 400;
}

function diaDaSemanaValido(valor: unknown): valor is DiaDaSemanaISO {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 7;
}

export function regraValida(regra: RegraDeRepeticao | undefined): boolean {
  if (!regra) return false;
  switch (regra.tipo) {
    case "unica":
      return true;
    case "diaria":
      return inteiroPositivo(regra.intervalo);
    case "semanal":
      return (
        inteiroPositivo(regra.intervalo) &&
        Array.isArray(regra.dias) &&
        regra.dias.length > 0 &&
        regra.dias.every(diaDaSemanaValido)
      );
    case "mensal":
      if (!inteiroPositivo(regra.intervalo)) return false;
      if (regra.modo === "dia") return Number.isInteger(regra.dia) && regra.dia >= 1 && regra.dia <= 31;
      return [1, 2, 3, 4, -1].includes(regra.ordem) && diaDaSemanaValido(regra.diaDaSemana);
    default:
      return false;
  }
}

/** Uma versão malformada (vinda de outro aparelho, por exemplo) não gera nada — nunca quebra a tela. */
export function versaoValida(versao: VersaoDaRecorrencia | null | undefined): versao is VersaoDaRecorrencia {
  return Boolean(
    versao &&
      typeof versao.desde === "string" &&
      (versao.faixa === "diario" || versao.faixa === "alternativo") &&
      typeof versao.texto === "string" &&
      versao.texto.trim() !== "" &&
      Number.isFinite(versao.inicio) &&
      Number.isFinite(versao.fim) &&
      versao.inicio >= VIRADA_DO_DIA &&
      versao.fim <= FIM_DO_DIA &&
      versao.inicio < versao.fim &&
      regraValida(versao.regra),
  );
}

/* -------------------------------------------------------------- calendário */

export function versoesOrdenadas(recorrencia: Recorrencia): VersaoDaRecorrencia[] {
  return [...(recorrencia.versoes ?? [])].sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0));
}

export function primeiraData(recorrencia: Recorrencia): DataISO | null {
  return versoesOrdenadas(recorrencia)[0]?.desde ?? null;
}

/** A versão que vale nesta data (a última que começou até ela). */
export function versaoVigente(recorrencia: Recorrencia, data: DataISO): VersaoDaRecorrencia | null {
  let vigente: VersaoDaRecorrencia | null = null;
  for (const versao of versoesOrdenadas(recorrencia)) {
    if (versao.desde <= data) vigente = versao;
    else break;
  }
  return vigente;
}

function modulo(valor: number, divisor: number): number {
  return ((valor % divisor) + divisor) % divisor;
}

/**
 * A regra conta a partir do `desde` da versão. Semanas contam pela segunda-feira
 * (e não por dias/7): assim dividir a série numa data de ocorrência nunca muda as
 * datas seguintes.
 */
function regraAconteceEm(regra: RegraDeRepeticao, desde: DataISO, data: DataISO, primeira: DataISO): boolean {
  switch (regra.tipo) {
    case "unica":
      return data === primeira;
    case "diaria":
      return modulo(diasEntre(desde, data), regra.intervalo) === 0;
    case "semanal": {
      if (!regra.dias.includes(diaDaSemanaISO(data))) return false;
      const semanas = diasEntre(semanaIdDe(desde), semanaIdDe(data)) / 7;
      return modulo(semanas, regra.intervalo) === 0;
    }
    case "mensal": {
      if (modulo(mesesEntre(desde, data), regra.intervalo) !== 0) return false;
      const dia = Number(data.slice(8, 10));
      const ultimo = ultimoDiaDoMes(data);
      if (regra.modo === "dia") return dia === Math.min(regra.dia, ultimo);
      if (diaDaSemanaISO(data) !== regra.diaDaSemana) return false;
      return regra.ordem === -1 ? dia + 7 > ultimo : Math.ceil(dia / 7) === regra.ordem;
    }
  }
}

/** A versão que gera ocorrência nesta data, ou null se a série não acontece nela. */
export function ocorreEm(recorrencia: Recorrencia, data: DataISO): VersaoDaRecorrencia | null {
  if (recorrencia.apagada) return null;
  const primeira = primeiraData(recorrencia);
  if (!primeira || data < primeira) return null;
  if (recorrencia.ate && data > recorrencia.ate) return null;
  const versao = versaoVigente(recorrencia, data);
  if (!versaoValida(versao)) return null;
  return regraAconteceEm(versao.regra, versao.desde, data, primeira) ? versao : null;
}

/** As próximas datas a partir de `desde` (inclusive) — para o diálogo mostrar o que vai acontecer. */
export function proximasDatas(recorrencia: Recorrencia, desde: DataISO, quantidade = 4, limiteDeDias = 800): DataISO[] {
  const datas: DataISO[] = [];
  for (let i = 0; i < limiteDeDias && datas.length < quantidade; i += 1) {
    const data = somarDias(desde, i);
    if (ocorreEm(recorrencia, data)) datas.push(data);
  }
  return datas;
}

/** Ordem igual em todos os aparelhos: quem começou antes vence um conflito de horário. */
function chaveDeOrdem(recorrencia: Recorrencia): string {
  return `${primeiraData(recorrencia) ?? "9999-99-99"}|${recorrencia.id}`;
}

export function recorrenciasOrdenadas(planner: Planner): Recorrencia[] {
  return [...(planner.recorrencias ?? [])].sort((a, b) =>
    chaveDeOrdem(a) < chaveDeOrdem(b) ? -1 : chaveDeOrdem(a) > chaveDeOrdem(b) ? 1 : 0,
  );
}

/* ------------------------------------------------------------- dia efetivo */

function blocoBase(recorrencia: Recorrencia, versao: VersaoDaRecorrencia, data: DataISO): Bloco {
  return {
    id: idDaOcorrencia(recorrencia.id, data),
    recorrenciaId: recorrencia.id,
    faixa: versao.faixa,
    inicio: versao.inicio,
    fim: versao.fim,
    texto: versao.texto,
    ...(versao.tinta ? { tinta: versao.tinta } : {}),
  };
}

/** A ocorrência como aparece: a série, com o que foi mudado só neste dia por cima. */
function montarOcorrencia(base: Bloco, gravado: Bloco | undefined): Bloco {
  if (!gravado) return base;
  const s = gravado.sobrescreve ?? {};
  const bloco: Bloco = { ...base };
  if (s.horario) {
    bloco.faixa = gravado.faixa;
    bloco.inicio = gravado.inicio;
    bloco.fim = gravado.fim;
  }
  if (s.texto) bloco.texto = gravado.texto;
  if (s.tinta) {
    if (gravado.tinta) bloco.tinta = gravado.tinta;
    else delete bloco.tinta;
  }
  if (gravado.estado) bloco.estado = gravado.estado;
  if (gravado.motivo) bloco.motivo = gravado.motivo;
  if (gravado.sobrescreve) bloco.sobrescreve = gravado.sobrescreve;
  if (gravado.atualizadoEm !== undefined) bloco.atualizadoEm = gravado.atualizadoEm;
  return bloco;
}

function colide(bloco: Bloco, outros: Bloco[], faixas: readonly FaixaHoraria[]): boolean {
  // Pela geometria encaixada na régua: é assim que aparecem na tela.
  const a = encaixarIntervalo(faixas, bloco.inicio, bloco.fim);
  return outros.some((outro) => {
    if (outro.faixa !== bloco.faixa) return false;
    const b = encaixarIntervalo(faixas, outro.inicio, outro.fim);
    return a.primeira <= b.ultima && b.primeira <= a.ultima;
  });
}

export interface OcorrenciaOculta {
  /** Ausente quando o que ficou de fora é um bloco da rotina, e não uma ocorrência. */
  recorrencia?: Recorrencia;
  bloco: Bloco;
  motivo: "pulada" | "sem-espaco";
}

/** Um bloco que a rotina pôs no dia e que ninguém tocou. */
function ehRotinaIntocada(bloco: Bloco): boolean {
  return bloco.id.startsWith("rot-") && !bloco.estado && !bloco.motivo;
}

export interface OcorrenciaViva {
  recorrencia: Recorrencia;
  versao: VersaoDaRecorrencia;
  base: Bloco;
}

export interface DiaEfetivo {
  dia: Dia;
  /** Ocorrências que estão na tela, por id do bloco. */
  vivas: Map<string, OcorrenciaViva>;
  /** As que deveriam acontecer hoje mas não aparecem — para a pessoa poder trazer de volta. */
  ocultas: OcorrenciaOculta[];
}

export function diaEfetivo(planner: Planner, data: DataISO): DiaEfetivo {
  const gravado = pegarDia(planner, data) ?? criarDia(data);
  const faixas = faixasDoPreset(planner.ajustes.presetHorarios);

  const ocorrenciasGravadas = new Map<string, Bloco>();
  const soltos: Bloco[] = [];
  const daRotina: Bloco[] = [];
  for (const bloco of gravado.blocos) {
    if (bloco.recorrenciaId) ocorrenciasGravadas.set(bloco.id, bloco);
    // A rotina é o molde do dia; um compromisso que se repete é uma decisão.
    // Ela entra depois, e cede o horário — senão o aparelho que aplicou a rotina
    // antes de receber a série esconderia a série para sempre.
    else if (ehRotinaIntocada(bloco)) daRotina.push(bloco);
    else soltos.push(bloco);
  }

  const aceitos: Bloco[] = [...soltos];
  const vivas = new Map<string, OcorrenciaViva>();
  const ocultas: OcorrenciaOculta[] = [];
  const acontecem = new Set<string>();

  for (const recorrencia of recorrenciasOrdenadas(planner)) {
    const versao = ocorreEm(recorrencia, data);
    if (!versao) continue;
    const base = blocoBase(recorrencia, versao, data);
    acontecem.add(base.id);

    const doDia = ocorrenciasGravadas.get(base.id);
    const noDia = doDia?.recorrenciaId === recorrencia.id ? doDia : undefined;
    const bloco = montarOcorrencia(base, noDia);

    const pulo = gravado.pulos?.[recorrencia.id];
    // Pular depois de editar esconde; editar depois de pular mostra.
    if (pulo?.ativo && (!noDia || (pulo.em ?? 0) >= (noDia.atualizadoEm ?? 0))) {
      ocultas.push({ recorrencia, bloco, motivo: "pulada" });
      continue;
    }
    if (colide(bloco, aceitos, faixas)) {
      ocultas.push({ recorrencia, bloco, motivo: "sem-espaco" });
      continue;
    }
    aceitos.push(bloco);
    vivas.set(bloco.id, { recorrencia, versao, base });
  }

  for (const bloco of daRotina) {
    if (colide(bloco, aceitos, faixas)) ocultas.push({ bloco, motivo: "sem-espaco" });
    else aceitos.push(bloco);
  }

  // Ocorrência gravada num dia em que a série não acontece mais (parou, mudou de
  // regra): se tinha estado, é registro do que aconteceu e continua aparecendo.
  for (const bloco of ocorrenciasGravadas.values()) {
    if (!acontecem.has(bloco.id) && bloco.estado) aceitos.push(bloco);
  }

  return { dia: { ...gravado, blocos: aceitos }, vivas, ocultas };
}

/** Os blocos do dia como a pessoa os vê: gravados + recorrências. */
export function blocosDoDia(planner: Planner, data: DataISO): Bloco[] {
  return diaEfetivo(planner, data).dia.blocos;
}

/** As ocorrências de uma data, sem olhar pulos nem o que está gravado (para a rotina não colidir). */
export function ocorrenciasBrutas(planner: Planner, data: DataISO): Bloco[] {
  const blocos: Bloco[] = [];
  for (const recorrencia of recorrenciasOrdenadas(planner)) {
    const versao = ocorreEm(recorrencia, data);
    if (versao) blocos.push(blocoBase(recorrencia, versao, data));
  }
  return blocos;
}

interface OpcoesDeEdicao {
  /**
   * Uma ocorrência que sumiu no resultado foi apagada de propósito e vira pulo
   * naquele dia. Ações que só reorganizam (copiar, aplicar rotina) passam false.
   */
  pularAusentes?: boolean;
}

/**
 * Edita o dia como a pessoa o vê e grava só o necessário. Ver o comentário do
 * topo do arquivo.
 */
export function atualizarDiaEfetivo(
  planner: Planner,
  data: DataISO,
  transformar: (dia: Dia) => Dia,
  opcoes: OpcoesDeEdicao = {},
): Planner {
  const pularAusentes = opcoes.pularAusentes ?? true;
  const { dia: antes, vivas } = diaEfetivo(planner, data);
  const depois = transformar(antes);
  if (depois === antes) return planner;

  const gravado = pegarDia(planner, data) ?? criarDia(data);
  const gravadosPorId = new Map(gravado.blocos.map((b) => [b.id, b]));
  const visiveisAntes = new Set(antes.blocos.map((b) => b.id));
  const depoisPorId = new Map(depois.blocos.map((b) => [b.id, b]));

  const blocos: Bloco[] = [];
  const pulos = { ...(gravado.pulos ?? {}) };

  for (const bloco of depois.blocos) {
    if (!vivas.has(bloco.id)) blocos.push(bloco);
  }

  for (const [id, viva] of vivas) {
    const resultado = depoisPorId.get(id);
    if (!resultado) {
      if (pularAusentes) pulos[viva.recorrencia.id] = { ativo: true };
      continue;
    }

    const { base } = viva;
    const sobrescreve: NonNullable<Bloco["sobrescreve"]> = {};
    if (resultado.faixa !== base.faixa || resultado.inicio !== base.inicio || resultado.fim !== base.fim) {
      sobrescreve.horario = true;
    }
    if (resultado.texto !== base.texto) sobrescreve.texto = true;
    if ((resultado.tinta ?? null) !== (base.tinta ?? null)) sobrescreve.tinta = true;

    const temSobrescrita = Object.keys(sobrescreve).length > 0;
    // Igual à série e sem marca: volta a ser só a série (nada gravado).
    if (!temSobrescrita && !resultado.estado && !resultado.motivo) continue;

    const anterior = gravadosPorId.get(id);
    blocos.push({
      id,
      recorrenciaId: viva.recorrencia.id,
      faixa: resultado.faixa,
      inicio: resultado.inicio,
      fim: resultado.fim,
      texto: resultado.texto,
      ...(resultado.tinta ? { tinta: resultado.tinta } : {}),
      ...(resultado.estado ? { estado: resultado.estado } : {}),
      ...(resultado.motivo ? { motivo: resultado.motivo } : {}),
      ...(temSobrescrita ? { sobrescreve } : {}),
      ...(anterior?.atualizadoEm !== undefined ? { atualizadoEm: anterior.atualizadoEm } : {}),
    });
  }

  // O que estava gravado mas não estava na tela (ocorrência pulada ou sem espaço,
  // bloco da rotina que cedeu o horário) segue como estava: a edição não o viu.
  const jaSaiu = new Set(blocos.map((b) => b.id));
  for (const bloco of gravado.blocos) {
    if (!visiveisAntes.has(bloco.id) && !jaSaiu.has(bloco.id)) blocos.push(bloco);
  }

  return atualizarDia(planner, data, () => {
    const novo: Dia = { ...depois, blocos };
    if (Object.keys(pulos).length > 0) novo.pulos = pulos;
    else delete novo.pulos;
    return novo;
  });
}

/* -------------------------------------------------------------- a série */

export interface CamposDaSerie {
  faixa: Faixa;
  inicio: number;
  fim: number;
  texto: string;
  tinta?: Tinta;
  regra: RegraDeRepeticao;
}

function mudarRecorrencia(
  planner: Planner,
  id: string,
  transformar: (recorrencia: Recorrencia) => Recorrencia,
): Planner {
  const lista = planner.recorrencias ?? [];
  if (!lista.some((r) => r.id === id)) return planner;
  return { ...planner, recorrencias: lista.map((r) => (r.id === id ? transformar(r) : r)) };
}

export function acharRecorrencia(planner: Planner, id: string | undefined): Recorrencia | undefined {
  return id ? planner.recorrencias?.find((r) => r.id === id) : undefined;
}

function mesmoConteudo(bloco: Bloco, campos: CamposDaSerie): boolean {
  return (
    bloco.faixa === campos.faixa &&
    bloco.inicio === campos.inicio &&
    bloco.fim === campos.fim &&
    bloco.texto.trim() === campos.texto.trim() &&
    (bloco.tinta ?? null) === (campos.tinta ?? null)
  );
}

function diasDaRegra(regra: RegraDeRepeticao): DiaDaSemanaISO[] {
  if (regra.tipo === "diaria") return [1, 2, 3, 4, 5, 6, 7];
  if (regra.tipo === "semanal") return regra.dias;
  return [];
}

/**
 * Faz um bloco se repetir.
 *
 * - A série começa na data do bloco quando ela é hoje ou depois, e na primeira
 *   data a partir de hoje quando o bloco é do passado — criar uma repetição não
 *   reescreve semanas já vividas.
 * - Se a data do bloco é uma ocorrência, o bloco vira a ocorrência: some (a série
 *   ocupa o lugar) ou, se já tinha marca (feito, não fiz, adiado), fica gravado
 *   como a ocorrência daquele dia, com a pendência apontando para o id novo.
 * - Cópias idênticas e sem marca em dias já gravados em que a série acontece são
 *   tiradas, e a rotina deixa de trazer o mesmo bloco.
 */
export function criarRecorrencia(
  planner: Planner,
  data: DataISO,
  blocoId: string,
  regra: RegraDeRepeticao,
  opcoes: { hoje: DataISO; ate?: DataISO | null; id?: string },
): { planner: Planner; id: string } | null {
  const bloco = diaEfetivo(planner, data).dia.blocos.find((b) => b.id === blocoId);
  if (!bloco || bloco.recorrenciaId || !bloco.texto.trim() || !regraValida(regra)) return null;

  const campos: CamposDaSerie = {
    faixa: bloco.faixa,
    inicio: bloco.inicio,
    fim: bloco.fim,
    texto: bloco.texto.trim(),
    ...(bloco.tinta ? { tinta: bloco.tinta } : {}),
    regra,
  };
  const id = opcoes.id ?? novoIdDeRecorrencia();

  // A regra ancora na data do bloco; a série só começa na primeira ocorrência
  // a partir do que vier depois: a data do bloco ou hoje.
  const ancora: Recorrencia = { id, versoes: [{ id: data, desde: data, ...campos }] };
  const inicioDaBusca = data < opcoes.hoje ? opcoes.hoje : data;
  const desde = regra.tipo === "unica" ? data : proximasDatas(ancora, inicioDaBusca, 1, 800)[0];
  if (!desde) return null;
  if (opcoes.ate && opcoes.ate < desde) return null;

  const recorrencia: Recorrencia = {
    id,
    versoes: [{ id: desde, desde, ...campos }],
    ...(opcoes.ate ? { ate: opcoes.ate } : {}),
  };
  let proximo: Planner = { ...planner, recorrencias: [...(planner.recorrencias ?? []), recorrencia] };

  // O bloco de origem vira a ocorrência daquele dia.
  if (desde === data) {
    const idNovo = idDaOcorrencia(id, data);
    const marcado = Boolean(bloco.estado || bloco.motivo);
    proximo = atualizarDia(proximo, data, (dia) => ({
      ...dia,
      blocos: marcado
        ? dia.blocos.map((b) => (b.id === blocoId ? { ...b, id: idNovo, recorrenciaId: id } : b))
        : dia.blocos.filter((b) => b.id !== blocoId),
    }));
    if (marcado) {
      proximo = atualizarSemana(proximo, semanaIdDe(data), (semana) => ({
        ...semana,
        adiados: semana.adiados.map((a) =>
          a.blocoRef && a.blocoRef.data === data && a.blocoRef.blocoId === blocoId
            ? { ...a, blocoRef: { data, blocoId: idNovo } }
            : a,
        ),
      }));
    }
  }

  // Cópias que a rotina já tinha espalhado pelas semanas abertas.
  for (const semana of Object.values(proximo.semanas)) {
    for (const dia of Object.values(semana.dias)) {
      if (dia.data < desde || !ocorreEm(recorrencia, dia.data)) continue;
      const copias = dia.blocos.filter(
        (b) => b.id !== blocoId && !b.recorrenciaId && !b.estado && !b.motivo && mesmoConteudo(b, campos),
      );
      if (copias.length === 0) continue;
      const ids = new Set(copias.map((b) => b.id));
      proximo = atualizarDia(proximo, dia.data, (d) => ({
        ...d,
        blocos: d.blocos.filter((b) => !ids.has(b.id)),
      }));
    }
  }

  // E a rotina não traz mais o mesmo bloco nos dias da semana da regra.
  const rotina = { ...proximo.rotina };
  let mudouRotina = false;
  for (const diaDaSemana of diasDaRegra(regra)) {
    const modelos = rotina[diaDaSemana] ?? [];
    const restantes = modelos.filter(
      (m) =>
        !(
          m.faixa === campos.faixa &&
          m.inicio === campos.inicio &&
          m.fim === campos.fim &&
          m.texto.trim() === campos.texto &&
          (m.tinta ?? null) === (campos.tinta ?? null)
        ),
    );
    if (restantes.length !== modelos.length) {
      rotina[diaDaSemana] = restantes;
      mudouRotina = true;
    }
  }
  if (mudouRotina) proximo = { ...proximo, rotina };

  return { planner: proximo, id };
}

/**
 * "Deste dia em diante": as versões que começavam nesta data ou depois são
 * substituídas pela nova. O dia em si volta a seguir a série (o que tinha sido
 * mudado só nele é esquecido; a marca fica).
 */
export function editarDesteDiaEmDiante(
  planner: Planner,
  recorrenciaId: string,
  data: DataISO,
  campos: CamposDaSerie,
): Planner {
  const recorrencia = acharRecorrencia(planner, recorrenciaId);
  if (!recorrencia || !campos.texto.trim() || !regraValida(campos.regra)) return planner;
  const primeira = primeiraData(recorrencia);
  const desde = primeira && data < primeira ? primeira : data;

  const nova: VersaoDaRecorrencia = {
    id: desde,
    desde,
    faixa: campos.faixa,
    inicio: campos.inicio,
    fim: campos.fim,
    texto: campos.texto.trim(),
    ...(campos.tinta ? { tinta: campos.tinta } : {}),
    regra: campos.regra,
  };
  if (!versaoValida(nova)) return planner;

  const comSerie = mudarRecorrencia(planner, recorrenciaId, (r) => ({
    ...r,
    versoes: [...r.versoes.filter((v) => v.desde < desde), nova],
  }));
  return voltarAoPadrao(comSerie, recorrenciaId, data, { manterPulo: true });
}

/** Muda (ou tira) o último dia da série. */
export function definirFimDaRecorrencia(planner: Planner, recorrenciaId: string, ate: DataISO | null): Planner {
  return mudarRecorrencia(planner, recorrenciaId, (r) => {
    if (ate) return { ...r, ate };
    const { ate: _ate, ...resto } = r;
    return { ...resto, ate: null };
  });
}

/** Para de repetir a partir desta data (inclusive). Sem ocorrência antes dela, a série some. */
export function pararDesteDiaEmDiante(planner: Planner, recorrenciaId: string, data: DataISO): Planner {
  const recorrencia = acharRecorrencia(planner, recorrenciaId);
  if (!recorrencia) return planner;
  const primeira = primeiraData(recorrencia);
  if (!primeira || data <= primeira) {
    return mudarRecorrencia(planner, recorrenciaId, (r) => ({ ...r, apagada: true }));
  }
  const ate = somarDias(data, -1);
  return mudarRecorrencia(planner, recorrenciaId, (r) => ({ ...r, ate }));
}

/**
 * Apagar a repetição: o que já aconteceu fica (história não se reescreve) e nada
 * acontece de hoje em diante.
 */
export function apagarRecorrencia(planner: Planner, recorrenciaId: string, hoje: DataISO): Planner {
  return pararDesteDiaEmDiante(planner, recorrenciaId, hoje);
}

export function pularOcorrencia(planner: Planner, recorrenciaId: string, data: DataISO): Planner {
  return atualizarDia(planner, data, (dia) => ({
    ...dia,
    pulos: { ...(dia.pulos ?? {}), [recorrenciaId]: { ativo: true } },
  }));
}

/**
 * Traz a ocorrência de volta ao que a série diz: desliga o pulo e esquece o que
 * foi mudado só neste dia. A marca (feito, não fiz, adiado) continua.
 */
export function voltarAoPadrao(
  planner: Planner,
  recorrenciaId: string,
  data: DataISO,
  opcoes: { manterPulo?: boolean } = {},
): Planner {
  const dia = pegarDia(planner, data);
  if (!dia) return planner;
  const id = idDaOcorrencia(recorrenciaId, data);
  const gravado = dia.blocos.find((b) => b.id === id);
  const pulo = dia.pulos?.[recorrenciaId];
  const desligarPulo = !opcoes.manterPulo && pulo?.ativo;
  if (!gravado?.sobrescreve && !desligarPulo) return planner;

  return atualizarDia(planner, data, (atual) => {
    let blocos = atual.blocos;
    if (gravado?.sobrescreve) {
      blocos = gravado.estado || gravado.motivo
        ? atual.blocos.map((b) => {
            if (b.id !== id) return b;
            const { sobrescreve: _s, ...resto } = b;
            return resto;
          })
        : atual.blocos.filter((b) => b.id !== id);
    }
    const novo: Dia = { ...atual, blocos };
    if (desligarPulo) novo.pulos = { ...(atual.pulos ?? {}), [recorrenciaId]: { ativo: false } };
    return novo;
  });
}

/* ------------------------------------------------------------ em palavras */

const NOMES_NO_PLURAL: Record<DiaDaSemanaISO, string> = {
  1: "segundas",
  2: "terças",
  3: "quartas",
  4: "quintas",
  5: "sextas",
  6: "sábados",
  7: "domingos",
};

const NOMES: Record<DiaDaSemanaISO, string> = {
  1: "segunda",
  2: "terça",
  3: "quarta",
  4: "quinta",
  5: "sexta",
  6: "sábado",
  7: "domingo",
};

function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

const ORDINAL: Record<string, string> = { "1": "1º", "2": "2º", "3": "3º", "4": "4º", "-1": "último" };

export function nomeDoDiaDaSemanaISO(dia: DiaDaSemanaISO): string {
  return NOMES[dia];
}

/** "Toda semana, aos domingos" · "A cada 2 semanas, às segundas e quartas" · "Todo 1º domingo do mês". */
export function descreverRegra(regra: RegraDeRepeticao): string {
  switch (regra.tipo) {
    case "unica":
      return "Só neste dia";
    case "diaria":
      return regra.intervalo === 1 ? "Todo dia" : `A cada ${regra.intervalo} dias`;
    case "semanal": {
      const dias = [...regra.dias].sort((a, b) => a - b);
      // "às segundas", "aos domingos": o artigo acompanha cada dia.
      const quando = juntar(dias.map((d) => `${d >= 6 ? "aos" : "às"} ${NOMES_NO_PLURAL[d]}`));
      if (dias.length === 7) return regra.intervalo === 1 ? "Toda semana, todos os dias" : `A cada ${regra.intervalo} semanas, todos os dias`;
      return regra.intervalo === 1 ? `Toda semana, ${quando}` : `A cada ${regra.intervalo} semanas, ${quando}`;
    }
    case "mensal": {
      const cada = regra.intervalo === 1 ? "Todo mês" : `A cada ${regra.intervalo} meses`;
      if (regra.modo === "dia") return `${cada}, no dia ${regra.dia}`;
      const ordinal = ORDINAL[String(regra.ordem)] ?? "";
      return `${cada}, no ${ordinal} ${NOMES[regra.diaDaSemana]}`;
    }
  }
}
