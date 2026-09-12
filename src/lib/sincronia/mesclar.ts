/**
 * Juntar dois planners — o deste aparelho e o que veio do servidor.
 *
 * A regra é sempre a mesma, aplicada no menor pedaço possível: entre duas
 * versões da mesma coisa, vence a de carimbo mais novo. Mesclar por bloco, e
 * não pelo planner inteiro, é o que permite o celular anotar a sexta enquanto o
 * computador mexe na quinta sem que um apague o outro.
 *
 * Apagar é a parte delicada: um item ausente pode ser "apagado aqui" ou "criado
 * lá". Por isso o app guarda lápides (id → quando foi apagado); some de vez
 * quem tem lápide mais nova do que a última edição do item.
 */

import type {
  Adiado,
  Carimbo,
  Compromisso,
  DataISO,
  Dia,
  DiaDaSemanaISO,
  Linha,
  MesId,
  Planner,
  Semana,
  SemanaId,
  Tarefa,
} from "@/lib/dominio/tipos";

interface ComId {
  id: string;
  atualizadoEm?: Carimbo;
}

/** Lápide velha não serve para nada e só engorda o arquivo. */
const VALIDADE_DA_LAPIDE_MS = 60 * 24 * 60 * 60 * 1000; // 60 dias

const DIAS_DA_SEMANA: DiaDaSemanaISO[] = [1, 2, 3, 4, 5, 6, 7];

function maisNovo(a: Carimbo | undefined, b: Carimbo | undefined): boolean {
  return (a ?? 0) > (b ?? 0);
}

/** Escolhe entre dois valores carimbados; empate fica com o local. */
function escolher<T>(
  local: T,
  carimboLocal: Carimbo | undefined,
  remoto: T,
  carimboRemoto: Carimbo | undefined,
): { valor: T; carimbo: Carimbo | undefined } {
  return maisNovo(carimboRemoto, carimboLocal)
    ? { valor: remoto, carimbo: carimboRemoto }
    : { valor: local, carimbo: carimboLocal };
}

function unirLapides(
  a: Record<string, Carimbo> | undefined,
  b: Record<string, Carimbo> | undefined,
  agora: Carimbo,
): Record<string, Carimbo> {
  const uniao: Record<string, Carimbo> = {};
  for (const [id, quando] of Object.entries({ ...a, ...b })) {
    const valor = Math.max(a?.[id] ?? 0, b?.[id] ?? 0, quando);
    if (agora - valor < VALIDADE_DA_LAPIDE_MS) uniao[id] = valor;
  }
  return uniao;
}

/**
 * Mescla duas listas de entidades com id.
 *
 * A ordem segue a lista local (é a que a pessoa está vendo); o que só existe do
 * outro lado entra no fim, na ordem em que estava lá.
 */
function mesclarLista<T extends ComId>(
  local: T[],
  remoto: T[],
  lapides: Record<string, Carimbo>,
): T[] {
  const porId = new Map<string, T>();
  const ordem: string[] = [];

  for (const item of local) {
    porId.set(item.id, item);
    ordem.push(item.id);
  }
  for (const item of remoto) {
    const atual = porId.get(item.id);
    if (!atual) {
      porId.set(item.id, item);
      ordem.push(item.id);
    } else if (maisNovo(item.atualizadoEm, atual.atualizadoEm)) {
      porId.set(item.id, item);
    }
  }

  return ordem
    .map((id) => porId.get(id))
    .filter((item): item is T => {
      if (!item) return false;
      const apagadoEm = lapides[item.id];
      // A lápide só ganha se for mais nova que a última edição do item: assim,
      // reescrever algo depois de apagar no outro aparelho traz o item de volta.
      return apagadoEm === undefined || !maisNovo(apagadoEm, item.atualizadoEm);
    });
}

function mesclarDia(local: Dia, remoto: Dia, agora: Carimbo): Dia {
  const lapides = unirLapides(local.removidos, remoto.removidos, agora);
  const diario = escolher(
    local.diario,
    local.diarioAtualizadoEm,
    remoto.diario,
    remoto.diarioAtualizadoEm,
  );

  const dia: Dia = {
    data: local.data,
    blocos: mesclarLista(local.blocos, remoto.blocos, lapides),
    diario: diario.valor,
    rotinaAplicada: local.rotinaAplicada || remoto.rotinaAplicada,
  };
  if (diario.carimbo !== undefined) dia.diarioAtualizadoEm = diario.carimbo;
  if (Object.keys(lapides).length > 0) dia.removidos = lapides;
  return dia;
}

function mesclarSemana(local: Semana, remoto: Semana, agora: Carimbo): Semana {
  const lapides = unirLapides(local.removidos, remoto.removidos, agora);
  const cabecalho = escolher(
    local.cabecalho,
    local.cabecalhoAtualizadoEm,
    remoto.cabecalho,
    remoto.cabecalhoAtualizadoEm,
  );
  const metaSemanal = escolher(
    local.metaSemanal,
    local.metaSemanalAtualizadoEm,
    remoto.metaSemanal,
    remoto.metaSemanalAtualizadoEm,
  );

  const dias: Record<DataISO, Dia> = {};
  for (const data of new Set([...Object.keys(local.dias), ...Object.keys(remoto.dias)])) {
    const aqui = local.dias[data];
    const la = remoto.dias[data];
    if (aqui && la) dias[data] = mesclarDia(aqui, la, agora);
    else if (aqui) dias[data] = aqui;
    else if (la) dias[data] = la;
  }

  const semana: Semana = {
    id: local.id,
    cabecalho: cabecalho.valor,
    compromissos: mesclarLista<Compromisso>(local.compromissos, remoto.compromissos, lapides),
    metasEPlanos: mesclarLista<Linha>(local.metasEPlanos, remoto.metasEPlanos, lapides),
    metaSemanal: metaSemanal.valor,
    adiados: mesclarLista<Adiado>(local.adiados, remoto.adiados, lapides),
    outrasMetas: mesclarLista<Linha>(local.outrasMetas, remoto.outrasMetas, lapides),
    tarefas: mesclarLista<Tarefa>(local.tarefas, remoto.tarefas, lapides),
    dias,
  };
  if (cabecalho.carimbo !== undefined) semana.cabecalhoAtualizadoEm = cabecalho.carimbo;
  if (metaSemanal.carimbo !== undefined) semana.metaSemanalAtualizadoEm = metaSemanal.carimbo;
  if (Object.keys(lapides).length > 0) semana.removidos = lapides;
  return semana;
}

/** Junta o planner local com o do servidor. Não altera nenhum dos dois. */
export function mesclarPlanners(local: Planner, remoto: Planner, agora: Carimbo = Date.now()): Planner {
  const semanas: Record<SemanaId, Semana> = {};
  for (const id of new Set([...Object.keys(local.semanas), ...Object.keys(remoto.semanas)])) {
    const aqui = local.semanas[id];
    const la = remoto.semanas[id];
    if (aqui && la) semanas[id] = mesclarSemana(aqui, la, agora);
    else if (aqui) semanas[id] = aqui;
    else if (la) semanas[id] = la;
  }

  const perfil = escolher(
    local.perfil,
    local.carimbos?.perfil,
    remoto.perfil,
    remoto.carimbos?.perfil,
  );
  const ajustes = escolher(
    local.ajustes,
    local.carimbos?.ajustes,
    remoto.ajustes,
    remoto.carimbos?.ajustes,
  );

  const rotina = { ...local.rotina };
  const carimbosDaRotina: Partial<Record<DiaDaSemanaISO, Carimbo>> = {
    ...(local.carimbos?.rotina ?? {}),
  };
  for (const dia of DIAS_DA_SEMANA) {
    const aqui = local.carimbos?.rotina?.[dia];
    const la = remoto.carimbos?.rotina?.[dia];
    if (maisNovo(la, aqui)) {
      rotina[dia] = remoto.rotina[dia];
      if (la !== undefined) carimbosDaRotina[dia] = la;
    }
  }

  const metasMensais = { ...local.metasMensais };
  const carimbosDasMetas: Record<MesId, Carimbo> = { ...(local.carimbos?.metasMensais ?? {}) };
  for (const mes of new Set([
    ...Object.keys(local.metasMensais),
    ...Object.keys(remoto.metasMensais),
  ])) {
    const aqui = local.carimbos?.metasMensais?.[mes];
    const la = remoto.carimbos?.metasMensais?.[mes];
    const valorRemoto = remoto.metasMensais[mes];
    if (valorRemoto && (maisNovo(la, aqui) || !(mes in local.metasMensais))) {
      metasMensais[mes] = valorRemoto;
      if (la !== undefined) carimbosDasMetas[mes] = la;
    }
  }

  return {
    versaoEsquema: 1,
    perfil: perfil.valor,
    ajustes: ajustes.valor,
    rotina,
    metasMensais,
    semanas,
    carimbos: {
      ...(perfil.carimbo !== undefined ? { perfil: perfil.carimbo } : {}),
      ...(ajustes.carimbo !== undefined ? { ajustes: ajustes.carimbo } : {}),
      rotina: carimbosDaRotina,
      metasMensais: carimbosDasMetas,
    },
  };
}

/** Os dois lados já estão iguais? Evita mandar ao servidor o que ele já tem. */
export function iguais(a: Planner, b: Planner): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
