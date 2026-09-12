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
  Semana,
  SemanaId,
  Tarefa,
} from "@/lib/dominio/tipos";

/** Entidade de lista: tem id e carimbo. */
interface ComId {
  id: string;
  atualizadoEm?: Carimbo;
}

const DIAS_DA_SEMANA: DiaDaSemanaISO[] = [1, 2, 3, 4, 5, 6, 7];

/** Compara ignorando o carimbo: mudar de hora não é mudar de conteúdo. */
function mesmoConteudo(a: unknown, b: unknown): boolean {
  return JSON.stringify(semCarimbo(a)) === JSON.stringify(semCarimbo(b));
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

function carimbarLista<T extends ComId>(
  antes: T[],
  depois: T[],
  agora: Carimbo,
): { itens: T[]; removidos: Record<string, Carimbo> } {
  const anteriores = new Map(antes.map((item) => [item.id, item]));
  const itens = depois.map((item) => {
    const anterior = anteriores.get(item.id);
    if (anterior && mesmoConteudo(anterior, item)) {
      return anterior.atualizadoEm === item.atualizadoEm
        ? item
        : ({ ...item, atualizadoEm: anterior.atualizadoEm ?? agora } as T);
    }
    return { ...item, atualizadoEm: agora } as T;
  });

  const presentes = new Set(depois.map((item) => item.id));
  const removidos: Record<string, Carimbo> = {};
  for (const id of anteriores.keys()) if (!presentes.has(id)) removidos[id] = agora;

  return { itens, removidos };
}

function carimbarDia(antes: Dia | undefined, depois: Dia, agora: Carimbo): Dia {
  const blocos = carimbarLista<Bloco>(antes?.blocos ?? [], depois.blocos, agora);
  const diarioMudou = (antes?.diario ?? "") !== depois.diario;

  const removidos = { ...(antes?.removidos ?? {}), ...(depois.removidos ?? {}), ...blocos.removidos };

  const dia: Dia = {
    ...depois,
    blocos: blocos.itens,
    diarioAtualizadoEm: diarioMudou
      ? agora
      : (depois.diarioAtualizadoEm ?? antes?.diarioAtualizadoEm),
  };
  if (Object.keys(removidos).length > 0) dia.removidos = removidos;
  return dia;
}

function carimbarSemana(antes: Semana | undefined, depois: Semana, agora: Carimbo): Semana {
  const compromissos = carimbarLista<Compromisso>(antes?.compromissos ?? [], depois.compromissos, agora);
  const metasEPlanos = carimbarLista<Linha>(antes?.metasEPlanos ?? [], depois.metasEPlanos, agora);
  const adiados = carimbarLista<Adiado>(antes?.adiados ?? [], depois.adiados, agora);
  const outrasMetas = carimbarLista<Linha>(antes?.outrasMetas ?? [], depois.outrasMetas, agora);
  const tarefas = carimbarLista<Tarefa>(antes?.tarefas ?? [], depois.tarefas, agora);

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
    cabecalhoAtualizadoEm: mesmoConteudo(antes?.cabecalho, depois.cabecalho)
      ? (depois.cabecalhoAtualizadoEm ?? antes?.cabecalhoAtualizadoEm)
      : agora,
    metaSemanalAtualizadoEm: mesmoConteudo(antes?.metaSemanal, depois.metaSemanal)
      ? (depois.metaSemanalAtualizadoEm ?? antes?.metaSemanalAtualizadoEm)
      : agora,
  };
  if (Object.keys(removidos).length > 0) semana.removidos = removidos;
  return semana;
}

/** Carimba em `depois` tudo o que mudou em relação a `antes`. */
export function carimbarMudancas(antes: Planner, depois: Planner, agora: Carimbo = Date.now()): Planner {
  if (antes === depois) return depois;

  const semanas: Record<SemanaId, Semana> = {};
  for (const [id, semana] of Object.entries(depois.semanas)) {
    semanas[id] = carimbarSemana(antes.semanas[id], semana, agora);
  }

  const rotina = { ...(antes.carimbos?.rotina ?? {}) };
  for (const dia of DIAS_DA_SEMANA) {
    if (!mesmoConteudo(antes.rotina[dia], depois.rotina[dia])) rotina[dia] = agora;
  }

  const metasMensais = { ...(antes.carimbos?.metasMensais ?? {}) };
  for (const [mes, valor] of Object.entries(depois.metasMensais)) {
    if (!mesmoConteudo(antes.metasMensais[mes], valor)) metasMensais[mes] = agora;
  }

  return {
    ...depois,
    semanas,
    carimbos: {
      perfil: mesmoConteudo(antes.perfil, depois.perfil) ? antes.carimbos?.perfil : agora,
      ajustes: mesmoConteudo(antes.ajustes, depois.ajustes) ? antes.carimbos?.ajustes : agora,
      rotina,
      metasMensais,
    },
  };
}
