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
 *
 * Campos que esta versão do app não conhece passam intactos (cada nível parte
 * dos dois lados), para um aparelho um pouco mais velho não apagar o que um mais
 * novo gravou. Empate de carimbo com valores diferentes se resolve igual nos
 * dois aparelhos — senão cada um ficaria com o seu e trocariam para sempre.
 */

import { ESQUEMA_ATUAL } from "@/lib/dominio/planner";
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
  Pulo,
  Recorrencia,
  Semana,
  SemanaId,
  Tarefa,
  VersaoDaRecorrencia,
} from "@/lib/dominio/tipos";
import { jsonCanonico, jsonCanonicoSemOrdem } from "./json";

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

/**
 * Escolhe entre dois valores carimbados. Empate com conteúdo diferente: vence o
 * de JSON "maior" — arbitrário, mas igual nos dois aparelhos.
 */
function escolher<T>(
  local: T,
  carimboLocal: Carimbo | undefined,
  remoto: T,
  carimboRemoto: Carimbo | undefined,
): { valor: T; carimbo: Carimbo | undefined } {
  if (maisNovo(carimboRemoto, carimboLocal)) return { valor: remoto, carimbo: carimboRemoto };
  if (maisNovo(carimboLocal, carimboRemoto)) return { valor: local, carimbo: carimboLocal };
  if (local === remoto) return { valor: local, carimbo: carimboLocal };
  const a = jsonCanonico(local ?? null);
  const b = jsonCanonico(remoto ?? null);
  return b > a ? { valor: remoto, carimbo: carimboRemoto } : { valor: local, carimbo: carimboLocal };
}

/** Grava ou tira a chave: `undefined` não pode ficar pendurado num objeto sincronizado. */
function definir<T extends object, K extends keyof T>(alvo: T, chave: K, valor: T[K] | undefined): void {
  if (valor === undefined) delete alvo[chave];
  else alvo[chave] = valor;
}

function unirLapides(
  a: Record<string, Carimbo> | undefined,
  b: Record<string, Carimbo> | undefined,
  agora: Carimbo,
  podar = true,
): Record<string, Carimbo> {
  const uniao: Record<string, Carimbo> = {};
  for (const id of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    const valor = Math.max(a?.[id] ?? 0, b?.[id] ?? 0);
    // Ocorrências de recorrência têm id determinístico: se a lápide expirasse, uma
    // edição antiga de outro aparelho voltaria. São poucas e pequenas; ficam.
    if (!podar || id.includes("@") || agora - valor < VALIDADE_DA_LAPIDE_MS) uniao[id] = valor;
  }
  return uniao;
}

/**
 * Mescla duas listas de entidades com id.
 *
 * A ordem segue a lista local (é a que a pessoa está vendo); o que só existe do
 * outro lado entra no fim, na ordem em que estava lá.
 */
function mesclarLista<T extends ComId>(local: T[], remoto: T[], lapides: Record<string, Carimbo>): T[] {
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
    } else if (
      !maisNovo(atual.atualizadoEm, item.atualizadoEm) &&
      jsonCanonico(item) > jsonCanonico(atual)
    ) {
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

function mesclarPulos(
  local: Record<string, Pulo> | undefined,
  remoto: Record<string, Pulo> | undefined,
): Record<string, Pulo> | undefined {
  if (!local && !remoto) return undefined;
  const saida: Record<string, Pulo> = {};
  for (const chave of new Set([...Object.keys(local ?? {}), ...Object.keys(remoto ?? {})])) {
    const a = local?.[chave];
    const b = remoto?.[chave];
    if (a && b) saida[chave] = escolher(a, a.em, b, b.em).valor;
    else if (a) saida[chave] = a;
    else if (b) saida[chave] = b;
  }
  return saida;
}

function mesclarDia(local: Dia, remoto: Dia, agora: Carimbo): Dia {
  const lapides = unirLapides(local.removidos, remoto.removidos, agora);
  const diario = escolher(local.diario, local.diarioAtualizadoEm, remoto.diario, remoto.diarioAtualizadoEm);
  const titulo = escolher(local.titulo, local.tituloAtualizadoEm, remoto.titulo, remoto.tituloAtualizadoEm);

  const dia: Dia = {
    ...remoto,
    ...local,
    data: local.data,
    blocos: mesclarLista(local.blocos, remoto.blocos, lapides),
    diario: diario.valor,
  };
  definir(dia, "diarioAtualizadoEm", diario.carimbo);
  definir(dia, "titulo", titulo.valor);
  definir(dia, "tituloAtualizadoEm", titulo.carimbo);
  definir(dia, "rotinaAplicada", local.rotinaAplicada || remoto.rotinaAplicada || undefined);
  definir(dia, "pulos", mesclarPulos(local.pulos, remoto.pulos));
  definir(dia, "removidos", Object.keys(lapides).length > 0 ? lapides : undefined);
  return dia;
}

function mesclarSemana(local: Semana, remoto: Semana, agora: Carimbo): Semana {
  const lapides = unirLapides(local.removidos, remoto.removidos, agora);
  const cabecalho = escolher(local.cabecalho, local.cabecalhoAtualizadoEm, remoto.cabecalho, remoto.cabecalhoAtualizadoEm);
  const metaSemanal = escolher(
    local.metaSemanal,
    local.metaSemanalAtualizadoEm,
    remoto.metaSemanal,
    remoto.metaSemanalAtualizadoEm,
  );
  const avaliacao = escolher(local.avaliacao, local.avaliacaoAtualizadoEm, remoto.avaliacao, remoto.avaliacaoAtualizadoEm);

  const dias: Record<DataISO, Dia> = {};
  for (const data of new Set([...Object.keys(local.dias), ...Object.keys(remoto.dias)])) {
    const aqui = local.dias[data];
    const la = remoto.dias[data];
    if (aqui && la) dias[data] = mesclarDia(aqui, la, agora);
    else if (aqui) dias[data] = aqui;
    else if (la) dias[data] = la;
  }

  const semana: Semana = {
    ...remoto,
    ...local,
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
  definir(semana, "cabecalhoAtualizadoEm", cabecalho.carimbo);
  definir(semana, "metaSemanalAtualizadoEm", metaSemanal.carimbo);
  definir(semana, "avaliacao", avaliacao.valor);
  definir(semana, "avaliacaoAtualizadoEm", avaliacao.carimbo);
  definir(semana, "removidos", Object.keys(lapides).length > 0 ? lapides : undefined);
  return semana;
}

function mesclarRecorrencia(local: Recorrencia, remoto: Recorrencia): Recorrencia {
  // Lápides de versão não expiram: são datas, poucas, e uma versão descartada que
  // voltasse mudaria a série inteira.
  const lapides = unirLapides(local.removidos, remoto.removidos, 0, false);
  const versoes = mesclarLista<VersaoDaRecorrencia>(local.versoes ?? [], remoto.versoes ?? [], lapides).sort(
    (a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0),
  );
  const ate = escolher(local.ate ?? null, local.ateAtualizadoEm, remoto.ate ?? null, remoto.ateAtualizadoEm);
  const apagada = escolher(
    Boolean(local.apagada),
    local.apagadaAtualizadoEm,
    Boolean(remoto.apagada),
    remoto.apagadaAtualizadoEm,
  );

  const recorrencia: Recorrencia = { ...remoto, ...local, id: local.id, versoes };
  definir(recorrencia, "ate", ate.valor ?? undefined);
  definir(recorrencia, "ateAtualizadoEm", ate.carimbo);
  definir(recorrencia, "apagada", apagada.valor || undefined);
  definir(recorrencia, "apagadaAtualizadoEm", apagada.carimbo);
  definir(recorrencia, "removidos", Object.keys(lapides).length > 0 ? lapides : undefined);
  return recorrencia;
}

function mesclarRecorrencias(local: Recorrencia[] | undefined, remoto: Recorrencia[] | undefined): Recorrencia[] | undefined {
  if (!local && !remoto) return undefined;
  const porId = new Map<string, Recorrencia>();
  for (const r of local ?? []) porId.set(r.id, r);
  for (const r of remoto ?? []) {
    const aqui = porId.get(r.id);
    porId.set(r.id, aqui ? mesclarRecorrencia(aqui, r) : r);
  }
  // Ordem pelo id: a mesma lista em todos os aparelhos.
  return [...porId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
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

  const perfil = escolher(local.perfil, local.carimbos?.perfil, remoto.perfil, remoto.carimbos?.perfil);
  const ajustes = escolher(local.ajustes, local.carimbos?.ajustes, remoto.ajustes, remoto.carimbos?.ajustes);

  const rotina = { ...local.rotina };
  const carimbosDaRotina: Partial<Record<DiaDaSemanaISO, Carimbo>> = { ...(local.carimbos?.rotina ?? {}) };
  for (const dia of DIAS_DA_SEMANA) {
    const escolhido = escolher(
      local.rotina[dia],
      local.carimbos?.rotina?.[dia],
      remoto.rotina[dia],
      remoto.carimbos?.rotina?.[dia],
    );
    rotina[dia] = escolhido.valor ?? [];
    if (escolhido.carimbo !== undefined) carimbosDaRotina[dia] = escolhido.carimbo;
  }

  const metasMensais = { ...local.metasMensais };
  const carimbosDasMetas: Record<MesId, Carimbo> = { ...(local.carimbos?.metasMensais ?? {}) };
  for (const mes of new Set([...Object.keys(local.metasMensais), ...Object.keys(remoto.metasMensais)])) {
    const aqui = local.metasMensais[mes];
    const la = remoto.metasMensais[mes];
    if (!la) continue;
    if (!aqui) {
      metasMensais[mes] = la;
      const carimbo = remoto.carimbos?.metasMensais?.[mes];
      if (carimbo !== undefined) carimbosDasMetas[mes] = carimbo;
      continue;
    }
    const escolhido = escolher(aqui, local.carimbos?.metasMensais?.[mes], la, remoto.carimbos?.metasMensais?.[mes]);
    metasMensais[mes] = escolhido.valor;
    if (escolhido.carimbo !== undefined) carimbosDasMetas[mes] = escolhido.carimbo;
  }

  const relidas = [local.diarioRelidoAte, remoto.diarioRelidoAte].filter(Boolean) as SemanaId[];

  const planner: Planner = {
    ...remoto,
    ...local,
    // Grava sempre o esquema deste código: é o que permite ao servidor reconhecer
    // (e recusar) um aparelho mais velho.
    versaoEsquema: ESQUEMA_ATUAL,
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
  definir(planner, "recorrencias", mesclarRecorrencias(local.recorrencias, remoto.recorrencias));
  definir(planner, "diarioRelidoAte", relidas.length > 0 ? relidas.sort()[relidas.length - 1] : undefined);
  return planner;
}

/**
 * Os dois lados já estão iguais? Evita mandar ao servidor o que ele já tem.
 * A ordem das listas não conta: o conteúdo é o mesmo ainda que cada aparelho
 * guarde os itens numa ordem (ver jsonCanonicoSemOrdem).
 */
export function iguais(a: Planner, b: Planner): boolean {
  return a === b || jsonCanonicoSemOrdem(a) === jsonCanonicoSemOrdem(b);
}
