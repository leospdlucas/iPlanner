/**
 * Carimbar o que mudou.
 *
 * As funções de domínio continuam puras e sem noção de tempo. Depois de cada
 * edição, esta passagem compara o planner de antes com o de depois e marca a
 * hora só no que realmente mudou — e deixa uma lápide no que foi apagado.
 *
 * Fazer isso num lugar só (em vez de espalhar `Date.now()` por trinta funções)
 * mantém o domínio testável e garante que nada escape sem carimbo: é o carimbo
 * que decide quem vence quando dois aparelhos editaram a mesma coisa.
 *
 * O carimbo nunca anda para trás numa mesma coisa: é no mínimo um a mais que o
 * anterior e que a lápide dela. Assim, num aparelho com o relógio atrasado,
 * reescrever algo depois de apagar ainda vence a lápide.
 */

import type {
  Adiado,
  Bloco,
  Carimbo,
  Compromisso,
  DataISO,
  Dia,
  DiaDaSemanaISO,
  Linha,
  Planner,
  Pulo,
  Recorrencia,
  Semana,
  SemanaId,
  Tarefa,
  VersaoDaRecorrencia,
} from "@/lib/dominio/tipos";
import { jsonCanonico } from "./json";

/** Entidade de lista: tem id e carimbo. */
interface ComId {
  id: string;
  atualizadoEm?: Carimbo;
}

const DIAS_DA_SEMANA: DiaDaSemanaISO[] = [1, 2, 3, 4, 5, 6, 7];

/** Compara ignorando carimbos e ordem de chaves: mudar de hora não é mudar de conteúdo. */
export function mesmoConteudo(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return jsonCanonico(semCarimbo(a)) === jsonCanonico(semCarimbo(b));
}

function semCarimbo(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(semCarimbo);
  if (valor && typeof valor === "object") {
    const copia: Record<string, unknown> = {};
    for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
      if (chave === "atualizadoEm" || chave.endsWith("AtualizadoEm") || chave === "removidos") continue;
      copia[chave] = semCarimbo(item);
    }
    return copia;
  }
  return valor;
}

function proximoCarimbo(agora: Carimbo, ...anteriores: (Carimbo | undefined)[]): Carimbo {
  return Math.max(agora, ...anteriores.map((c) => (c ?? -1) + 1));
}

function carimbarLista<T extends ComId>(
  antes: T[],
  depois: T[],
  agora: Carimbo,
  lapides: Record<string, Carimbo> | undefined,
): { itens: T[]; removidos: Record<string, Carimbo> } {
  if (antes === depois) return { itens: depois, removidos: {} };
  const anteriores = new Map(antes.map((item) => [item.id, item]));
  const itens = depois.map((item) => {
    const anterior = anteriores.get(item.id);
    if (anterior === item) return item;
    if (anterior && mesmoConteudo(anterior, item)) {
      return anterior.atualizadoEm === item.atualizadoEm
        ? item
        : ({ ...item, atualizadoEm: anterior.atualizadoEm ?? agora } as T);
    }
    return {
      ...item,
      atualizadoEm: proximoCarimbo(agora, anterior?.atualizadoEm, lapides?.[item.id]),
    } as T;
  });

  const presentes = new Set(depois.map((item) => item.id));
  const removidos: Record<string, Carimbo> = {};
  for (const [id, anterior] of anteriores) {
    if (!presentes.has(id)) removidos[id] = proximoCarimbo(agora, anterior.atualizadoEm);
  }

  return { itens, removidos };
}

/** Um campo carimbado à parte (texto do diário, título, avaliação…). */
function carimboDoCampo(
  valorAntes: unknown,
  valorDepois: unknown,
  carimboAntes: Carimbo | undefined,
  carimboDepois: Carimbo | undefined,
  agora: Carimbo,
): Carimbo | undefined {
  if (mesmoConteudo(valorAntes ?? "", valorDepois ?? "")) return carimboDepois ?? carimboAntes;
  return proximoCarimbo(agora, carimboAntes);
}

/**
 * Pulos nunca perdem a chave: a que sumiu vira "desligado". Sem isso, desfazer
 * um pulo que já tinha ido ao servidor seria desfeito na junção seguinte.
 */
function carimbarPulos(
  antes: Record<string, Pulo> | undefined,
  depois: Record<string, Pulo> | undefined,
  agora: Carimbo,
): Record<string, Pulo> | undefined {
  if (antes === depois) return depois;
  const saida: Record<string, Pulo> = {};
  for (const chave of new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])) {
    const a = antes?.[chave];
    const d = depois?.[chave] ?? (a ? { ativo: false } : undefined);
    if (!d) continue;
    saida[chave] =
      a && a.ativo === d.ativo
        ? { ativo: d.ativo, ...(a.em !== undefined ? { em: a.em } : d.em !== undefined ? { em: d.em } : {}) }
        : { ativo: d.ativo, em: proximoCarimbo(agora, a?.em) };
  }
  return Object.keys(saida).length > 0 ? saida : undefined;
}

function carimbarDia(antes: Dia | undefined, depois: Dia, agora: Carimbo): Dia {
  if (antes === depois) return depois;
  const blocos = carimbarLista<Bloco>(antes?.blocos ?? [], depois.blocos, agora, antes?.removidos);
  const removidos = { ...(antes?.removidos ?? {}), ...(depois.removidos ?? {}), ...blocos.removidos };

  const dia: Dia = {
    ...depois,
    blocos: blocos.itens,
  };
  const diario = carimboDoCampo(antes?.diario, depois.diario, antes?.diarioAtualizadoEm, depois.diarioAtualizadoEm, agora);
  if (diario !== undefined) dia.diarioAtualizadoEm = diario;
  const titulo = carimboDoCampo(antes?.titulo, depois.titulo, antes?.tituloAtualizadoEm, depois.tituloAtualizadoEm, agora);
  if (titulo !== undefined) dia.tituloAtualizadoEm = titulo;

  const pulos = carimbarPulos(antes?.pulos, depois.pulos, agora);
  if (pulos) dia.pulos = pulos;
  else delete dia.pulos;

  if (Object.keys(removidos).length > 0) dia.removidos = removidos;
  return dia;
}

function carimbarSemana(antes: Semana | undefined, depois: Semana, agora: Carimbo): Semana {
  if (antes === depois) return depois;
  const lapides = antes?.removidos;
  const compromissos = carimbarLista<Compromisso>(antes?.compromissos ?? [], depois.compromissos, agora, lapides);
  const metasEPlanos = carimbarLista<Linha>(antes?.metasEPlanos ?? [], depois.metasEPlanos, agora, lapides);
  const adiados = carimbarLista<Adiado>(antes?.adiados ?? [], depois.adiados, agora, lapides);
  const outrasMetas = carimbarLista<Linha>(antes?.outrasMetas ?? [], depois.outrasMetas, agora, lapides);
  const tarefas = carimbarLista<Tarefa>(antes?.tarefas ?? [], depois.tarefas, agora, lapides);

  const dias: Record<DataISO, Dia> = {};
  for (const [data, dia] of Object.entries(depois.dias)) {
    dias[data] = carimbarDia(antes?.dias[data], dia, agora);
  }

  const removidos = {
    ...(antes?.removidos ?? {}),
    ...(depois.removidos ?? {}),
    ...compromissos.removidos,
    ...metasEPlanos.removidos,
    ...adiados.removidos,
    ...outrasMetas.removidos,
    ...tarefas.removidos,
  };

  const semana: Semana = {
    ...depois,
    compromissos: compromissos.itens,
    metasEPlanos: metasEPlanos.itens,
    adiados: adiados.itens,
    outrasMetas: outrasMetas.itens,
    tarefas: tarefas.itens,
    dias,
  };
  const cabecalho = carimboDoCampo(antes?.cabecalho, depois.cabecalho, antes?.cabecalhoAtualizadoEm, depois.cabecalhoAtualizadoEm, agora);
  if (cabecalho !== undefined) semana.cabecalhoAtualizadoEm = cabecalho;
  const meta = carimboDoCampo(antes?.metaSemanal, depois.metaSemanal, antes?.metaSemanalAtualizadoEm, depois.metaSemanalAtualizadoEm, agora);
  if (meta !== undefined) semana.metaSemanalAtualizadoEm = meta;
  const avaliacao = carimboDoCampo(antes?.avaliacao, depois.avaliacao, antes?.avaliacaoAtualizadoEm, depois.avaliacaoAtualizadoEm, agora);
  if (avaliacao !== undefined) semana.avaliacaoAtualizadoEm = avaliacao;

  if (Object.keys(removidos).length > 0) semana.removidos = removidos;
  return semana;
}

/**
 * Cada versão da série tem carimbo próprio, e o fim (`ate`) e o apagamento
 * também: "parar em dezembro" num aparelho e "mudar para 9h a partir de outubro"
 * no outro somam, em vez de um apagar o outro.
 */
function carimbarRecorrencia(antes: Recorrencia | undefined, depois: Recorrencia, agora: Carimbo): Recorrencia {
  if (antes === depois) return depois;
  const versoes = carimbarLista<VersaoDaRecorrencia>(antes?.versoes ?? [], depois.versoes, agora, antes?.removidos);
  const removidos = { ...(antes?.removidos ?? {}), ...(depois.removidos ?? {}), ...versoes.removidos };
  const recorrencia: Recorrencia = { ...depois, versoes: versoes.itens };

  const ate = carimboDoCampo(antes?.ate ?? null, depois.ate ?? null, antes?.ateAtualizadoEm, depois.ateAtualizadoEm, agora);
  if (ate !== undefined && (depois.ate || antes?.ate || depois.ateAtualizadoEm)) recorrencia.ateAtualizadoEm = ate;
  const apagada = carimboDoCampo(Boolean(antes?.apagada), Boolean(depois.apagada), antes?.apagadaAtualizadoEm, depois.apagadaAtualizadoEm, agora);
  if (apagada !== undefined && (depois.apagada || antes?.apagada || depois.apagadaAtualizadoEm)) {
    recorrencia.apagadaAtualizadoEm = apagada;
  }

  if (Object.keys(removidos).length > 0) recorrencia.removidos = removidos;
  return recorrencia;
}

/** Carimba em `depois` tudo o que mudou em relação a `antes`. */
export function carimbarMudancas(antes: Planner, depois: Planner, agora: Carimbo = Date.now()): Planner {
  if (antes === depois) return depois;

  let semanas = depois.semanas;
  if (antes.semanas !== depois.semanas) {
    semanas = {};
    for (const [id, semana] of Object.entries(depois.semanas) as [SemanaId, Semana][]) {
      // A semana que ninguém tocou é a mesma referência: nada a comparar.
      semanas[id] = carimbarSemana(antes.semanas[id], semana, agora);
    }
  }

  let recorrencias = depois.recorrencias;
  if (antes.recorrencias !== depois.recorrencias) {
    const anteriores = new Map((antes.recorrencias ?? []).map((r) => [r.id, r]));
    const lista = (depois.recorrencias ?? []).map((r) => carimbarRecorrencia(anteriores.get(r.id), r, agora));

    // Uma série que sumiu da lista (um Ctrl+Z na criação, por exemplo) não pode
    // apenas sumir: a junção uniria as listas e o outro aparelho a traria de
    // volta. Vira "apagada", carimbada — que é como apagar já funciona.
    const presentes = new Set(lista.map((r) => r.id));
    for (const [id, anterior] of anteriores) {
      if (presentes.has(id)) continue;
      lista.push({
        ...anterior,
        apagada: true,
        apagadaAtualizadoEm: proximoCarimbo(agora, anterior.apagadaAtualizadoEm),
      });
    }
    recorrencias = lista.length > 0 ? lista : undefined;
  }

  const rotina = { ...(antes.carimbos?.rotina ?? {}) };
  for (const dia of DIAS_DA_SEMANA) {
    if (!mesmoConteudo(antes.rotina[dia], depois.rotina[dia])) rotina[dia] = proximoCarimbo(agora, rotina[dia]);
  }

  const metasMensais = { ...(antes.carimbos?.metasMensais ?? {}) };
  for (const [mes, valor] of Object.entries(depois.metasMensais)) {
    if (!mesmoConteudo(antes.metasMensais[mes], valor)) metasMensais[mes] = proximoCarimbo(agora, metasMensais[mes]);
  }

  const resultado: Planner = {
    ...depois,
    semanas,
    carimbos: {
      perfil: mesmoConteudo(antes.perfil, depois.perfil)
        ? antes.carimbos?.perfil
        : proximoCarimbo(agora, antes.carimbos?.perfil),
      ajustes: mesmoConteudo(antes.ajustes, depois.ajustes)
        ? antes.carimbos?.ajustes
        : proximoCarimbo(agora, antes.carimbos?.ajustes),
      rotina,
      metasMensais,
    },
  };
  if (recorrencias) resultado.recorrencias = recorrencias;
  return resultado;
}
