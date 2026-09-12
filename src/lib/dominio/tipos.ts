/**
 * Modelo de dados do iPlanner.
 *
 * Vocabulário igual ao da planilha original (ver docs/ESPEC.md, parte 1): a
 * unidade é a semana (segunda a domingo, como as abas), cada dia tem dois
 * planejamentos lado a lado (diário e alternativo) e um diário de anotações; a
 * página de metas guarda compromissos, metas, indicadores, adiados e tarefas.
 */

/** "2020-05-07" — data no fuso local, sem hora. */
export type DataISO = string;
/** DataISO da segunda-feira da semana: "2020-05-04". */
export type SemanaId = string;
/** "2020-05". */
export type MesId = string;
/** Minutos desde 00:00 do dia. O "00h" do fim do dia é 1440 (e termina em 1500). */
export type Minutos = number;

/** As duas colunas de planejamento do dia. */
export type Faixa = "diario" | "alternativo";

/** Como o bloco terminou. Ausente = ainda em aberto. */
export type EstadoBloco = "feito" | "nao-feito" | "adiado";

/** Cores de bloco. Nomes de categoria, não de cor: a paleta é do tema. */
export type Tinta = "trabalho" | "estudo" | "igreja" | "casa" | "saude" | "lazer";

export interface Bloco {
  id: string;
  faixa: Faixa;
  /** Início em minutos, alinhado a uma borda de horário do preset. */
  inicio: Minutos;
  /** Fim em minutos, exclusivo. */
  fim: Minutos;
  texto: string;
  estado?: EstadoBloco;
  /** Preenchido quando o estado é "nao-feito": vira linha no diário. */
  motivo?: string;
  tinta?: Tinta;
}

export interface Dia {
  data: DataISO;
  blocos: Bloco[];
  /** "Anotações / Diário" — texto livre com quebras de linha. */
  diario: string;
  /** A rotina do dia da semana já foi aplicada aqui? Evita reaplicar. */
  rotinaAplicada?: boolean;
}

export type EstadoCompromisso = "aberto" | "realizado" | "adiado";

/** Linha de "Compromissos para nos concentrar". */
export interface Compromisso {
  id: string;
  texto: string;
  estado: EstadoCompromisso;
}

/** Linha simples de lista ("Metas e Planos", "Outras Metas Pessoais ou da Dupla"). */
export interface Linha {
  id: string;
  texto: string;
  feito?: boolean;
}

/** Linha de "Compromissos Adiados" + "Prazo para cumprir". */
export interface Adiado {
  id: string;
  texto: string;
  prazo: DataISO | null;
  resolvido: boolean;
  /** Quando nasceu de um compromisso adiado. */
  compromissoId?: string;
  /** Quando nasceu de um bloco do dia marcado como adiado. */
  blocoRef?: { data: DataISO; blocoId: string };
  /** Veio herdado da semana anterior. */
  herdadoDe?: SemanaId;
}

/** Linha de "Anotações - Lista de tarefas". */
export interface Tarefa {
  id: string;
  oQue: string;
  como: string;
  quando: string;
  comQuem: string;
  feito: boolean;
  /** Espelhada de um compromisso (como as fórmulas =B6 da planilha). */
  compromissoId?: string;
}

/** Metas digitadas para a semana (as células cinza da planilha). */
export interface MetasContagem {
  realizados: number | null;
  adiados: number | null;
}

export interface Semana {
  id: SemanaId;
  /** Sobrescritas manuais do cabeçalho; vazio = valor calculado. */
  cabecalho: { mes?: string; primeiraSemana?: string; ultimaSemana?: string };
  compromissos: Compromisso[];
  metasEPlanos: Linha[];
  metaSemanal: MetasContagem;
  adiados: Adiado[];
  outrasMetas: Linha[];
  tarefas: Tarefa[];
  dias: Record<DataISO, Dia>;
}

export interface BlocoRotina {
  faixa: Faixa;
  inicio: Minutos;
  fim: Minutos;
  texto: string;
  tinta?: Tinta;
}

/** 1 = segunda … 7 = domingo (ISO). */
export type DiaDaSemanaISO = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type PresetHorarios = "planilha" | "meia-hora" | "hora";
export type Tema = "sistema" | "claro" | "escuro";

export interface Ajustes {
  presetHorarios: PresetHorarios;
  tema: Tema;
  /**
   * Multiplicador do tamanho de tudo (1 = 100%). Não mexe só na letra: a régua
   * de horários, os blocos e as pautas crescem juntos, senão a grade deixaria
   * de bater com o texto.
   */
  escala: number;
}

export interface Perfil {
  /** Nome de quem planeja — aparece no cabeçalho e no nome do arquivo exportado. */
  nome: string;
  /** Rótulo usado em "Outras Metas Pessoais ou da Dupla". */
  rotuloDupla: string;
}

export interface Planner {
  versaoEsquema: 1;
  perfil: Perfil;
  ajustes: Ajustes;
  rotina: Record<DiaDaSemanaISO, BlocoRotina[]>;
  /** Metas mensais digitadas, por mês. */
  metasMensais: Record<MesId, MetasContagem>;
  semanas: Record<SemanaId, Semana>;
}
