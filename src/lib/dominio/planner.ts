/**
 * O planner inteiro: criação de semanas, rotina, adiados e o que amarra dia e
 * semana.
 *
 * Na planilha, cada semana era um arquivo novo, copiado do anterior: os dias
 * úteis já vinham com o "TRABALHO" das 9h às 18h e os compromissos adiados eram
 * recopiados à mão. Aqui a semana nasce sozinha com a rotina aplicada e com os
 * adiados que ficaram pendentes na semana anterior.
 *
 * Todas as funções são puras: recebem o planner e devolvem outro.
 */

import type {
  Adiado,
  Bloco,
  BlocoRotina,
  DataISO,
  Dia,
  DiaDaSemanaISO,
  EstadoBloco,
  Linha,
  Planner,
  Semana,
  SemanaId,
} from "./tipos";
import { inserirBloco, sincronizarLinhaDoDiario } from "./blocos";
import { diaDaSemanaISO, diasDaSemana, semanaIdDe, somarSemanas } from "./datas";
import { encaixarIntervalo, faixasDoPreset } from "./horarios";
import { novoId } from "./id";
import { atualizarDiaEfetivo, blocosDoDia, ocorrenciasBrutas } from "./recorrencias";

/** Quantas semanas para trás procurar pendências ao criar uma semana. */
const JANELA_DE_HERANCA = 12;

/** O esquema que este código grava. Ver Planner.versaoEsquema. */
export const ESQUEMA_ATUAL = 2;

export function criarPlanner(): Planner {
  return {
    versaoEsquema: ESQUEMA_ATUAL,
    perfil: { nome: "", rotuloDupla: "Dupla" },
    ajustes: { presetHorarios: "planilha", tema: "sistema", escala: 1 },
    rotina: { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] },
    metasMensais: {},
    semanas: {},
  };
}

export function criarDia(data: DataISO): Dia {
  return { data, blocos: [], diario: "" };
}

export function criarSemana(id: SemanaId): Semana {
  const dias: Record<DataISO, Dia> = {};
  for (const data of diasDaSemana(id)) dias[data] = criarDia(data);
  return {
    id,
    cabecalho: {},
    compromissos: [],
    metasEPlanos: [],
    metaSemanal: { realizados: null, adiados: null },
    adiados: [],
    outrasMetas: [],
    tarefas: [],
    dias,
  };
}

/**
 * O bloco que a rotina põe num dia novo. O id sai da data e do horário, não do
 * acaso: dois aparelhos que abrem a mesma semana antes de sincronizar criam o
 * mesmo bloco — e a junção não duplica o TRABALHO.
 */
function blocoDaRotina(modelo: BlocoRotina, data: DataISO): Bloco {
  return {
    id: `rot-${data}-${modelo.faixa}-${modelo.inicio}`,
    faixa: modelo.faixa,
    inicio: modelo.inicio,
    fim: modelo.fim,
    texto: modelo.texto,
    ...(modelo.tinta ? { tinta: modelo.tinta } : {}),
  };
}

/** Aplica a rotina do dia da semana num dia ainda intocado, sem cobrir um compromisso que se repete. */
function diaComRotina(planner: Planner, dia: Dia): Dia {
  if (dia.rotinaAplicada || dia.blocos.length > 0) return dia;
  const modelos = planner.rotina[diaDaSemanaISO(dia.data)] ?? [];
  if (modelos.length === 0) return { ...dia, rotinaAplicada: true };

  const faixas = faixasDoPreset(planner.ajustes.presetHorarios);
  const ocorrencias = ocorrenciasBrutas(planner, dia.data).map((b) => ({
    faixa: b.faixa,
    ...encaixarIntervalo(faixas, b.inicio, b.fim),
  }));
  const blocos = modelos
    .map((modelo) => blocoDaRotina(modelo, dia.data))
    .filter((bloco) => {
      const a = encaixarIntervalo(faixas, bloco.inicio, bloco.fim);
      return !ocorrencias.some(
        (o) => o.faixa === bloco.faixa && a.primeira <= o.ultima && o.primeira <= a.ultima,
      );
    });
  return { ...dia, blocos, rotinaAplicada: true };
}

/** Pendências não resolvidas da semana anterior mais recente que tenha dados. */
function herdarAdiados(planner: Planner, id: SemanaId): Adiado[] {
  for (let volta = 1; volta <= JANELA_DE_HERANCA; volta += 1) {
    const anterior = planner.semanas[somarSemanas(id, -volta)];
    if (!anterior) continue;
    const pendentes = anterior.adiados.filter((a) => !a.resolvido);
    return pendentes.map((a) => {
      // Determinístico pelo mesmo motivo da rotina: dois aparelhos, uma pendência.
      // A âncora é a pendência ORIGINAL, não a cópia da semana anterior: se um
      // aparelho pulou uma semana no meio, o id ainda é o mesmo dos dois lados.
      const origemId = a.origemId ?? a.id;
      return {
        id: `her-${id}-${origemId}`,
        texto: a.texto,
        prazo: a.prazo,
        resolvido: false,
        herdadoDe: anterior.id,
        origemId,
      };
    });
  }
  return [];
}

/** Garante que a semana existe, já com rotina aplicada e pendências herdadas. */
export function garantirSemana(planner: Planner, id: SemanaId): Planner {
  const existente = planner.semanas[id];
  if (existente) {
    // Defensivo: uma semana importada pode vir sem algum dia.
    const faltando = diasDaSemana(id).filter((d) => !existente.dias[d]);
    if (faltando.length === 0) return planner;
    const dias = { ...existente.dias };
    for (const data of faltando) dias[data] = diaComRotina(planner, criarDia(data));
    return { ...planner, semanas: { ...planner.semanas, [id]: { ...existente, dias } } };
  }

  const base = criarSemana(id);
  const dias: Record<DataISO, Dia> = {};
  for (const [data, dia] of Object.entries(base.dias)) dias[data] = diaComRotina(planner, dia);

  const semana: Semana = { ...base, dias, adiados: herdarAdiados(planner, id) };
  return { ...planner, semanas: { ...planner.semanas, [id]: semana } };
}

export function atualizarSemana(
  planner: Planner,
  id: SemanaId,
  transformar: (semana: Semana) => Semana,
): Planner {
  const comSemana = garantirSemana(planner, id);
  const semana = comSemana.semanas[id];
  if (!semana) return comSemana;
  return { ...comSemana, semanas: { ...comSemana.semanas, [id]: transformar(semana) } };
}

export function atualizarDia(
  planner: Planner,
  data: DataISO,
  transformar: (dia: Dia) => Dia,
): Planner {
  return atualizarSemana(planner, semanaIdDe(data), (semana) => {
    const dia = semana.dias[data] ?? criarDia(data);
    return { ...semana, dias: { ...semana.dias, [data]: transformar(dia) } };
  });
}

export function pegarSemana(planner: Planner, id: SemanaId): Semana | undefined {
  return planner.semanas[id];
}

export function pegarDia(planner: Planner, data: DataISO): Dia | undefined {
  return planner.semanas[semanaIdDe(data)]?.dias[data];
}

/* ------------------------------------------------------------------ rotina */

export function salvarDiaComoRotina(planner: Planner, data: DataISO): Planner {
  const dia = pegarDia(planner, data);
  if (!dia) return planner;
  const modelos: BlocoRotina[] = dia.blocos
    // Compromissos que se repetem já têm a série: copiá-los para a rotina criaria
    // um bloco solto por semana, escondendo a série e ignorando as mudanças dela.
    .filter((b) => b.texto.trim() !== "" && !b.recorrenciaId)
    .map((b) => ({
      faixa: b.faixa,
      inicio: b.inicio,
      fim: b.fim,
      texto: b.texto,
      ...(b.tinta ? { tinta: b.tinta } : {}),
    }));
  const indice = diaDaSemanaISO(data);
  return { ...planner, rotina: { ...planner.rotina, [indice]: modelos } };
}

export function limparRotina(planner: Planner, indice: DiaDaSemanaISO): Planner {
  return { ...planner, rotina: { ...planner.rotina, [indice]: [] } };
}

/** Acrescenta a rotina ao dia, só onde houver espaço livre (não apaga nada). */
export function aplicarRotina(planner: Planner, data: DataISO): Planner {
  const modelos = planner.rotina[diaDaSemanaISO(data)] ?? [];
  if (modelos.length === 0) return planner;
  const faixas = faixasDoPreset(planner.ajustes.presetHorarios);

  return atualizarDiaEfetivo(
    planner,
    data,
    (dia) => {
      let atual: Dia = { ...dia, rotinaAplicada: true };
      for (const modelo of modelos) {
        const resultado = inserirBloco(atual, modelo, faixas);
        if (resultado) atual = resultado.dia;
      }
      return atual;
    },
    { pularAusentes: false },
  );
}

/**
 * Copia os blocos de um dia para outro (o diário fica onde está). Os
 * compromissos que se repetem não são copiados nem apagados: cada dia tem os seus.
 */
export function copiarDia(planner: Planner, de: DataISO, para: DataISO): Planner {
  const origem = blocosDoDia(planner, de).filter((b) => !b.recorrenciaId);
  const faixas = faixasDoPreset(planner.ajustes.presetHorarios);

  return atualizarDiaEfetivo(planner, para, (destino) => {
    let atual: Dia = {
      ...destino,
      blocos: destino.blocos.filter((b) => b.recorrenciaId),
      rotinaAplicada: true,
    };
    for (const bloco of origem) {
      const resultado = inserirBloco(
        atual,
        {
          faixa: bloco.faixa,
          inicio: bloco.inicio,
          fim: bloco.fim,
          texto: bloco.texto,
          ...(bloco.tinta ? { tinta: bloco.tinta } : {}),
        },
        faixas,
      );
      if (resultado) atual = resultado.dia;
    }
    return atual;
  }, { pularAusentes: false });
}

/** Tira os blocos do dia. Os compromissos que se repetem ficam — pular um é outra ação. */
export function limparDia(planner: Planner, data: DataISO): Planner {
  return atualizarDiaEfetivo(
    planner,
    data,
    (dia) => ({ ...dia, blocos: dia.blocos.filter((b) => b.recorrenciaId), rotinaAplicada: true }),
    { pularAusentes: false },
  );
}

/* ------------------------------------------------- estado do bloco e adiados */

/**
 * Marca o bloco como feito / não fiz / adiado.
 *
 * "Não fiz" escreve o motivo no diário, como a pessoa fazia à mão. "Adiado"
 * abre uma linha em "Compromissos Adiados" da semana, para não ficar só um
 * risco no dia e nada no planejamento da semana.
 */
export function marcarEstadoDoBloco(
  planner: Planner,
  data: DataISO,
  blocoId: string,
  estado: EstadoBloco | null,
  motivo?: string,
): Planner {
  // Pelo dia efetivo: marcar uma ocorrência de recorrência grava só aquele dia.
  const bloco = blocosDoDia(planner, data).find((b) => b.id === blocoId);
  if (!bloco) return planner;

  const comBloco = atualizarDiaEfetivo(planner, data, (atual) => {
    const blocos = atual.blocos.map((b) => {
      if (b.id !== blocoId) return b;
      const { estado: _e, motivo: _m, ...resto } = b;
      if (!estado) return resto;
      return estado === "nao-feito" && motivo?.trim()
        ? { ...resto, estado, motivo: motivo.trim() }
        : { ...resto, estado };
    });

    const diario =
      estado === "nao-feito"
        ? sincronizarLinhaDoDiario(atual.diario, bloco.texto, motivo?.trim() ?? "")
        : sincronizarLinhaDoDiario(atual.diario, bloco.texto, null);

    return { ...atual, blocos, diario };
  }, { pularAusentes: false });

  return atualizarSemana(comBloco, semanaIdDe(data), (semana) => {
    const outros = semana.adiados.filter(
      (a) => !(a.blocoRef && a.blocoRef.data === data && a.blocoRef.blocoId === blocoId),
    );
    if (estado !== "adiado") return { ...semana, adiados: outros };
    const adiado: Adiado = {
      id: novoId("adi"),
      texto: bloco.texto,
      prazo: null,
      resolvido: false,
      blocoRef: { data, blocoId },
    };
    return { ...semana, adiados: [...outros, adiado] };
  });
}

/* --------------------------------------------------------- listas da semana */

export function linhaVazia(): Linha {
  return { id: novoId("lin"), texto: "" };
}

export function definirPerfil(planner: Planner, perfil: Partial<Planner["perfil"]>): Planner {
  return { ...planner, perfil: { ...planner.perfil, ...perfil } };
}

export function definirAjustes(planner: Planner, ajustes: Partial<Planner["ajustes"]>): Planner {
  return { ...planner, ajustes: { ...planner.ajustes, ...ajustes } };
}

/**
 * Traz para o esquema atual um planner gravado por uma versão anterior do app.
 * Do 1 para o 2 nada muda de forma — os campos novos são opcionais —, só o número.
 */
export function normalizarPlanner(planner: Planner): Planner {
  if ((planner.versaoEsquema ?? 1) >= ESQUEMA_ATUAL) return planner;
  return { ...planner, versaoEsquema: ESQUEMA_ATUAL };
}
