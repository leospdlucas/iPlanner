import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Onde o servidor guarda o planner sincronizado.
 *
 * Em produção é Postgres (Neon, Vercel Postgres, o que estiver em DATABASE_URL).
 * Sem essa variável — desenvolvimento e testes — cai num arquivo por chave, para
 * o sincronismo ser testável de ponta a ponta sem subir banco nenhum.
 *
 * O servidor nunca vê a chave: só a impressão (SHA-256) que o navegador manda.
 */

export interface Guardado {
  versao: number;
  planner: unknown;
  atualizadoEm: string;
}

const PASTA_LOCAL = path.join(process.cwd(), ".sincronia");

function ehHexDe64(valor: string): boolean {
  return /^[0-9a-f]{64}$/.test(valor);
}

/* ------------------------------------------------------------ arquivo local */

async function lerDoArquivo(impressao: string): Promise<Guardado | null> {
  try {
    const conteudo = await readFile(path.join(PASTA_LOCAL, `${impressao}.json`), "utf8");
    return JSON.parse(conteudo) as Guardado;
  } catch {
    return null;
  }
}

async function gravarNoArquivo(impressao: string, guardado: Guardado): Promise<void> {
  await mkdir(PASTA_LOCAL, { recursive: true });
  await writeFile(path.join(PASTA_LOCAL, `${impressao}.json`), JSON.stringify(guardado), "utf8");
}

/* ----------------------------------------------------------------- Postgres */

type Consulta = <T = Record<string, unknown>>(
  texto: string,
  valores?: unknown[],
) => Promise<{ rows: T[] }>;

let consultar: Consulta | null = null;
let tabelaPronta = false;

async function pegarConsulta(): Promise<Consulta | null> {
  if (!process.env.DATABASE_URL) return null;
  if (consultar) return consultar;

  const { Pool } = await import("pg");
  // Uma conexão por instância: em serverless, pool grande só serve para
  // esgotar o limite do banco.
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1,
    ssl: process.env.DATABASE_URL.includes("localhost") ? undefined : { rejectUnauthorized: true },
  });
  consultar = ((texto, valores) => pool.query(texto, valores)) as Consulta;
  return consultar;
}

async function garantirTabela(consulta: Consulta): Promise<void> {
  if (tabelaPronta) return;
  await consulta(`
    create table if not exists planner_sincronizado (
      impressao text primary key,
      versao bigint not null,
      dados jsonb not null,
      atualizado_em timestamptz not null default now()
    )
  `);
  tabelaPronta = true;
}

/* -------------------------------------------------------------------- portas */

export async function lerPlanner(impressao: string): Promise<Guardado | null> {
  if (!ehHexDe64(impressao)) return null;
  const consulta = await pegarConsulta();
  if (!consulta) return lerDoArquivo(impressao);

  await garantirTabela(consulta);
  const { rows } = await consulta<{ versao: string; dados: unknown; atualizado_em: Date }>(
    "select versao, dados, atualizado_em from planner_sincronizado where impressao = $1",
    [impressao],
  );
  const linha = rows[0];
  if (!linha) return null;
  return {
    versao: Number(linha.versao),
    planner: linha.dados,
    atualizadoEm: new Date(linha.atualizado_em).toISOString(),
  };
}

/** Só a versão, sem trazer o planner — para responder "nada mudou" sem gastar rede. */
export async function lerVersao(impressao: string): Promise<number | null> {
  if (!ehHexDe64(impressao)) return null;
  const consulta = await pegarConsulta();
  if (!consulta) return (await lerDoArquivo(impressao))?.versao ?? null;

  await garantirTabela(consulta);
  const { rows } = await consulta<{ versao: string }>(
    "select versao from planner_sincronizado where impressao = $1",
    [impressao],
  );
  return rows[0] ? Number(rows[0].versao) : null;
}

function esquemaDe(planner: unknown): number {
  const valor = (planner as { versaoEsquema?: unknown } | null)?.versaoEsquema;
  return typeof valor === "number" && Number.isFinite(valor) ? valor : 1;
}

export interface ResultadoDaGravacao {
  ok: boolean;
  /** Quando o servidor já estava à frente, devolve o que ele tem. */
  atual?: Guardado;
  guardado?: Guardado;
  /**
   * O planner que chegou é de um esquema mais velho do que o guardado: veio de
   * um aparelho com o app desatualizado, que descartaria campos que não conhece.
   */
  esquemaVelho?: boolean;
}

/**
 * Grava se — e só se — a versão que o aparelho viu ainda é a do servidor.
 *
 * É o que impede o último a chegar de apagar o trabalho de quem gravou no meio
 * do caminho: quem perde a corrida recebe a versão nova, mescla e tenta de novo.
 */
export async function gravarPlanner(
  impressao: string,
  versaoEsperada: number,
  planner: unknown,
): Promise<ResultadoDaGravacao> {
  if (!ehHexDe64(impressao)) return { ok: false };

  const consulta = await pegarConsulta();
  const agora = new Date().toISOString();

  if (!consulta) {
    const atual = await lerDoArquivo(impressao);
    if (atual && esquemaDe(atual.planner) > esquemaDe(planner)) return { ok: false, esquemaVelho: true };
    if ((atual?.versao ?? 0) !== versaoEsperada) return { ok: false, ...(atual ? { atual } : {}) };
    const guardado: Guardado = { versao: versaoEsperada + 1, planner, atualizadoEm: agora };
    await gravarNoArquivo(impressao, guardado);
    return { ok: true, guardado };
  }

  await garantirTabela(consulta);

  if (versaoEsperada === 0) {
    const { rows } = await consulta<{ versao: string }>(
      `insert into planner_sincronizado (impressao, versao, dados, atualizado_em)
       values ($1, 1, $2, now())
       on conflict (impressao) do nothing
       returning versao`,
      [impressao, JSON.stringify(planner)],
    );
    if (rows.length === 0) {
      const atual = await lerPlanner(impressao);
      return { ok: false, ...(atual ? { atual } : {}) };
    }
    return { ok: true, guardado: { versao: 1, planner, atualizadoEm: agora } };
  }

  // O esquema entra na condição do UPDATE: entre ler e gravar nada escapa.
  const { rows } = await consulta<{ versao: string }>(
    `update planner_sincronizado
        set versao = versao + 1, dados = $3, atualizado_em = now()
      where impressao = $1 and versao = $2
        and coalesce((dados->>'versaoEsquema')::int, 1) <= $4
      returning versao`,
    [impressao, versaoEsperada, JSON.stringify(planner), esquemaDe(planner)],
  );
  if (rows.length === 0) {
    const atual = await lerPlanner(impressao);
    if (atual && esquemaDe(atual.planner) > esquemaDe(planner)) return { ok: false, esquemaVelho: true };
    return { ok: false, ...(atual ? { atual } : {}) };
  }
  return { ok: true, guardado: { versao: versaoEsperada + 1, planner, atualizadoEm: agora } };
}
