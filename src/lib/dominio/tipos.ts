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

/**
 * Quando a entidade foi editada pela última vez (epoch em ms).
 *
 * É o que permite juntar dois aparelhos sem perder trabalho: na dúvida entre
 * duas versões da mesma coisa, vence a mais recente. Fica opcional porque
 * planners gravados antes do sincronismo não têm o campo.
 */
export type Carimbo = number;

export interface Bloco {
  id: string;
  atualizadoEm?: Carimbo;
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
  /**
   * Este bloco é uma ocorrência de uma recorrência (id `${recorrencia}@${data}`).
   * Gravado, ele guarda o que é só daquele dia: o estado e o motivo, sempre, e
   * os campos que a pessoa mudou só ali (`sobrescreve`). O resto continua
   * vindo da série — mudar a série depois ainda chega a este dia.
   */
  recorrenciaId?: string;
  sobrescreve?: { horario?: true; texto?: true; tinta?: true };
}

/** "Neste dia, não": uma ocorrência pulada. Nunca é apagado, só desligado. */
export interface Pulo {
  ativo: boolean;
  em?: Carimbo;
}

export interface Dia {
  data: DataISO;
  blocos: Bloco[];
  /** "Anotações / Diário" — texto livre com quebras de linha. */
  diario: string;
  diarioAtualizadoEm?: Carimbo;
  /** Um nome para o dia ("batismo do Pedro"), escrito por quem planeja. "" = sem título. */
  titulo?: string;
  tituloAtualizadoEm?: Carimbo;
  /** A rotina do dia da semana já foi aplicada aqui? Evita reaplicar. */
  rotinaAplicada?: boolean;
  /** Ocorrências de recorrências puladas neste dia, por id da recorrência. */
  pulos?: Record<string, Pulo>;
  /**
   * Lápides: id do bloco apagado → quando. Sem isso, o outro aparelho, que
   * ainda tem o bloco, o ressuscitaria na próxima sincronização.
   */
  removidos?: Record<string, Carimbo>;
}

/* ------------------------------------------------------------ recorrência */

export type OrdemNoMes = 1 | 2 | 3 | 4 | -1;

export type RegraDeRepeticao =
  /** Um compromisso de um dia só (a porta para compartilhar um evento avulso). */
  | { tipo: "unica" }
  | { tipo: "diaria"; intervalo: number }
  | { tipo: "semanal"; intervalo: number; dias: DiaDaSemanaISO[] }
  | { tipo: "mensal"; intervalo: number; modo: "dia"; dia: number }
  | { tipo: "mensal"; intervalo: number; modo: "posicao"; ordem: OrdemNoMes; diaDaSemana: DiaDaSemanaISO };

/**
 * Como a série é a partir de `desde` — até a véspera da próxima versão. Editar
 * "deste dia em diante" acrescenta uma versão; o passado não muda.
 */
export interface VersaoDaRecorrencia {
  /** Igual a `desde`: a versão é identificada pela data em que começa. */
  id: DataISO;
  desde: DataISO;
  atualizadoEm?: Carimbo;
  faixa: Faixa;
  inicio: Minutos;
  fim: Minutos;
  texto: string;
  tinta?: Tinta;
  regra: RegraDeRepeticao;
}

/** Um compromisso que se repete ("Igreja", todo domingo às 10h). */
export interface Recorrencia {
  id: string;
  versoes: VersaoDaRecorrencia[];
  /** Último dia (inclusive). Ausente ou null = sem fim. */
  ate?: DataISO | null;
  ateAtualizadoEm?: Carimbo;
  /** Apagada sem nunca ter acontecido. Não expira como as lápides. */
  apagada?: boolean;
  apagadaAtualizadoEm?: Carimbo;
  /** Lápides das versões descartadas (desde → quando). */
  removidos?: Record<string, Carimbo>;
}

export type EstadoCompromisso = "aberto" | "realizado" | "adiado";

/** Linha de "Compromissos para nos concentrar". */
export interface Compromisso {
  id: string;
  texto: string;
  estado: EstadoCompromisso;
  atualizadoEm?: Carimbo;
}

/** Linha simples de lista ("Metas e Planos", "Outras Metas Pessoais ou da Dupla"). */
export interface Linha {
  id: string;
  texto: string;
  feito?: boolean;
  atualizadoEm?: Carimbo;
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
  /**
   * O id da pendência original, carregado por todas as heranças. É o que faz
   * dois aparelhos criarem a MESMA pendência herdada mesmo que um deles tenha
   * pulado uma semana no caminho.
   */
  origemId?: string;
  atualizadoEm?: Carimbo;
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
  atualizadoEm?: Carimbo;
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
  cabecalhoAtualizadoEm?: Carimbo;
  metaSemanalAtualizadoEm?: Carimbo;
  /** "Avaliação da semana": escrita depois de reler os sete dias no Diário. */
  avaliacao?: string;
  avaliacaoAtualizadoEm?: Carimbo;
  /** Lápides das listas da semana (compromissos, metas, adiados, tarefas). */
  removidos?: Record<string, Carimbo>;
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
  /**
   * 1: até o 1.1.x. 2: título do dia, avaliação, recorrências e dia de 24h. O
   * servidor recusa gravar um planner de esquema mais velho do que o guardado.
   */
  versaoEsquema: number;
  perfil: Perfil;
  ajustes: Ajustes;
  rotina: Record<DiaDaSemanaISO, BlocoRotina[]>;
  /** Metas mensais digitadas, por mês. */
  metasMensais: Record<MesId, MetasContagem>;
  semanas: Record<SemanaId, Semana>;
  /** Compromissos que se repetem. As ocorrências não são gravadas: são calculadas por dia. */
  recorrencias?: Recorrencia[];
  /**
   * A semana mais recente que já foi relida no Diário. É o que apaga a ponta da
   * fita na divisória — em todos os aparelhos, porque na junção vence a maior
   * (e por isso reler não se desfaz).
   */
  diarioRelidoAte?: SemanaId;
  /** Carimbos do que não é lista: perfil, ajustes, rotina e metas mensais. */
  carimbos?: {
    perfil?: Carimbo;
    ajustes?: Carimbo;
    rotina?: Partial<Record<DiaDaSemanaISO, Carimbo>>;
    metasMensais?: Record<MesId, Carimbo>;
  };
}
