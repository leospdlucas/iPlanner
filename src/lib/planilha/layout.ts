/**
 * O layout da planilha original, medido célula a célula (docs/ESPEC.md, parte 1).
 *
 * Exportação e importação leem daqui — assim o arquivo que sai do app é o mesmo
 * arquivo que a pessoa já usava, e o que ela já tem continua abrindo.
 */

export const COR_MOLDURA = "FF333F50";
export const COR_FAIXA = "FFD0CECE";
export const COR_META = "FFF2F2F2";
export const COR_PAPEL = "FFFFFFFF";

export const ABA_METAS = "Metas Semanais e Mensais";
export const ABAS_DOS_DIAS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
] as const;

/** Largura das colunas (unidade do Excel), exatamente como no arquivo original. */
export const LARGURAS_DIA: Record<string, number> = {
  A: 2.71,
  B: 6.86,
  C: 5.29,
  D: 9.14,
  E: 5.57,
  F: 4.43,
  G: 29.71,
  H: 9.14,
  I: 8.43,
  J: 8.43,
  K: 28.43,
  L: 2.57,
  M: 2.71,
  N: 39.14,
  O: 37.86,
  P: 26.86,
  Q: 12.43,
  R: 2.57,
};

export const LARGURAS_METAS: Record<string, number> = {
  A: 1.71,
  B: 17.57,
  C: 12.57,
  D: 10.71,
  E: 13.71,
  F: 11.0,
  G: 23.0,
  H: 22.14,
  I: 1.57,
  J: 1.86,
  K: 9.14,
  L: 22.86,
  M: 11.14,
  N: 41.0,
  O: 11.14,
  P: 2.14,
  Q: 8.14,
  R: 5.29,
  S: 1.43,
};

/* ------------------------------------------------------------- aba de dia */

export const DIA = {
  ultimaLinha: 34,
  ultimaColuna: 18,
  /** Colunas que formam a moldura escura: A, L, M e R. */
  colunasDaMoldura: [1, 12, 13, 18],
  linhaCabecalho: 2,
  linhaBandas: 3,
  primeiraLinhaDeHorario: 4,
  ultimaLinhaDeHorario: 33,
  colunaDosHorarios: 2,
  diario: { coluna: 14, colunaFim: 17, primeiraLinha: 3, ultimaLinha: 33 },
  faixas: {
    diario: { inicio: 3, fim: 7 },
    alternativo: { inicio: 8, fim: 11 },
  },
} as const;

/* ----------------------------------------------------------- aba de metas */

export const METAS = {
  ultimaLinha: 31,
  ultimaColuna: 19,
  /** Colunas que formam a moldura escura: A, I, J e S. */
  colunasDaMoldura: [1, 9, 10, 19],
  linhaTitulo: 2,
  linhaRotulos: 3,
  linhaValores: 4,
  linhaBandasDasListas: 5,
  primeiraLinhaDasListas: 6,
  ultimaLinhaDasListas: 18,
  linhaIndicadores: 19,
  linhaRealizados: 20,
  linhaAdiados: 21,
  linhaBandaAdiados: 22,
  primeiraLinhaAdiados: 23,
  ultimaLinhaAdiados: 26,
  linhaBandaOutras: 27,
  primeiraLinhaOutras: 28,
  ultimaLinhaOutras: 30,
  tarefas: {
    linhaTitulo: 2,
    linhaColunas: 3,
    primeiraLinha: 4,
    ultimaLinha: 30,
    colunas: [
      { rotulo: "O quê?", inicio: 11, fim: 12 },
      { rotulo: "Como?", inicio: 13, fim: 14 },
      { rotulo: "Quando?", inicio: 15, fim: 16 },
      { rotulo: "Com quem?", inicio: 17, fim: 18 },
    ],
  },
} as const;

export const ROTULOS = {
  tituloMetas: "Metas e planos Semanais e Mensais",
  mes: "Mês:",
  primeiraSemana: "Primeira Semana",
  ultimaSemana: "Última Semana",
  compromissos: "Compromissos para nos concentrar",
  metasEPlanos: "Metas e Planos",
  indicadores: "Indicadores",
  metaMensal: "Meta Mensal",
  realizado: "Realizado",
  metaSemanal: "Meta Semanal",
  metaSemanalRealizado: "Meta Semanal Realizado",
  linhaCompromissos: "Compromissos",
  realizados: "Realizados",
  adiados: "Adiados",
  compromissosAdiados: "Compromissos Adiados",
  prazo: "Prazo para cumprir",
  outrasMetas: "Outras Metas Pessoais ou da Dupla",
  tarefas: "Anotações - Lista de tarefas  ",
  planejamentoDiario: "Planejamento Diário",
  planejamentoAlternativo: "Planejamento Alternativo",
  diario: "Anotações / Diário",
} as const;

/** Abreviação usada no nome do arquivo, no padrão do usuário (qui_6Mai_…). */
export const ABREVIACAO_DO_MES = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;
