/**
 * Exportar a semana como .xlsx — no layout do arquivo original.
 *
 * Não é "exportar dados": é devolver a planilha. Mesmas oito abas, mesma
 * moldura #333F50, mesmas faixas #D0CECE, mesmas larguras de coluna, e os
 * blocos como células mescladas na vertical com o texto centralizado — inclusive
 * a letra grande quando o bloco é longo e o texto é curto, como o "TRABALHO"
 * de 22 pontos das segundas-feiras.
 */

import type { Borders, Workbook, Worksheet } from "exceljs";

import {
  diasDaSemana,
  formatarDataBR,
  mesDaData,
  mesDaSemana,
  nomeDoMes,
  intervaloCurtoDaSemana,
  semanasDoMes,
  slugDoDia,
  ABREVIACOES_DIAS,
  deISO,
} from "@/lib/dominio/datas";
import { FAIXAS_DA_PLANILHA_ORIGINAL, FIM_DO_DIA, VIRADA_DO_DIA, rotuloDeMinutos } from "@/lib/dominio/horarios";
import { indicadoresDaSemana } from "@/lib/dominio/indicadores";
import { criarDia, criarSemana } from "@/lib/dominio/planner";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import { linhasDeTarefas } from "@/lib/dominio/tarefas";
import type { Bloco, DataISO, Planner, Semana, SemanaId } from "@/lib/dominio/tipos";
import {
  ABAS_DOS_DIAS,
  ABA_METAS,
  ABREVIACAO_DO_MES,
  COR_FAIXA,
  COR_META,
  COR_MOLDURA,
  COR_PAPEL,
  DIA,
  LARGURAS_DIA,
  LARGURAS_METAS,
  METAS,
  ROTULOS,
} from "./layout";

const FINA = { style: "thin" as const, color: { argb: "FF000000" } };
const BORDAS_FINAS: Partial<Borders> = { top: FINA, left: FINA, bottom: FINA, right: FINA };

async function carregarExcel() {
  const modulo = await import("exceljs/dist/exceljs.min.js");
  return (modulo.default ?? modulo) as typeof import("exceljs");
}

function definirLarguras(ws: Worksheet, larguras: Record<string, number>): void {
  for (const [coluna, largura] of Object.entries(larguras)) {
    ws.getColumn(coluna).width = largura;
  }
}

function pintar(ws: Worksheet, linha: number, coluna: number, cor: string): void {
  ws.getCell(linha, coluna).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: cor },
  };
}

function molduraEscura(
  ws: Worksheet,
  ultimaLinha: number,
  ultimaColuna: number,
  colunasDaMoldura: readonly number[],
): void {
  for (let linha = 1; linha <= ultimaLinha; linha += 1) {
    for (let coluna = 1; coluna <= ultimaColuna; coluna += 1) {
      const naBorda =
        linha === 1 || linha === ultimaLinha || colunasDaMoldura.includes(coluna);
      if (naBorda) pintar(ws, linha, coluna, COR_MOLDURA);
    }
  }
}

interface OpcoesDeCelula {
  texto?: string | number;
  faixa?: boolean;
  meta?: boolean;
  papel?: boolean;
  alinhamento?: "left" | "center" | "right";
  vertical?: "top" | "middle";
  tamanho?: number;
  riscado?: boolean;
  italico?: boolean;
  quebrar?: boolean;
}

function celula(ws: Worksheet, linha: number, coluna: number, opcoes: OpcoesDeCelula = {}): void {
  const celula = ws.getCell(linha, coluna);
  if (opcoes.texto !== undefined) celula.value = opcoes.texto === "" ? null : opcoes.texto;
  celula.border = BORDAS_FINAS;
  celula.font = {
    name: "Calibri",
    size: opcoes.tamanho ?? 11,
    strike: opcoes.riscado ?? false,
    italic: opcoes.italico ?? false,
  };
  celula.alignment = {
    horizontal: opcoes.alinhamento ?? "left",
    vertical: opcoes.vertical ?? "top",
    wrapText: opcoes.quebrar ?? false,
  };
  if (opcoes.faixa) pintar(ws, linha, coluna, COR_FAIXA);
  else if (opcoes.meta) pintar(ws, linha, coluna, COR_META);
  else if (opcoes.papel) pintar(ws, linha, coluna, COR_PAPEL);
}

function grade(
  ws: Worksheet,
  de: [number, number],
  ate: [number, number],
  opcoes: OpcoesDeCelula = {},
): void {
  for (let linha = de[0]; linha <= ate[0]; linha += 1) {
    for (let coluna = de[1]; coluna <= ate[1]; coluna += 1) {
      celula(ws, linha, coluna, opcoes);
    }
  }
}

function mesclar(ws: Worksheet, de: [number, number], ate: [number, number]): void {
  if (de[0] === ate[0] && de[1] === ate[1]) return;
  try {
    ws.mergeCells(de[0], de[1], ate[0], ate[1]);
  } catch {
    // Já mesclado por uma passagem anterior: o layout final é o mesmo.
  }
}

/** Bloco comprido com texto curto pede letra grande, como o "TRABALHO" original. */
function tamanhoDoBloco(quantidadeDeFaixas: number, texto: string): number {
  return quantidadeDeFaixas >= 8 && texto.length <= 18 ? 22 : 11;
}

export interface LinhaDeHorario {
  inicio: number;
  fim: number;
  rotulo: string;
}

/**
 * As linhas de horário da aba de um dia.
 *
 * A base são as 30 linhas do arquivo original. Entram linhas a mais só quando
 * o dia precisa: a madrugada (1h, 2h, 3h) e o começo da manhã (4h, 5h, 6h)
 * quando há bloco nessas horas, e uma divisão a mais quando um bloco começa ou
 * termina no meio de uma linha (um bloco das 7:30, por exemplo). Sem essa
 * divisão, dois blocos que começassem na mesma linha disputariam a célula — e
 * um deles sumia na ida e volta.
 */
export function linhasDaAbaDoDia(blocos: Bloco[]): LinhaDeHorario[] {
  const bordas = new Set<number>(FAIXAS_DA_PLANILHA_ORIGINAL.map((f) => f.inicio));
  bordas.add(FAIXAS_DA_PLANILHA_ORIGINAL[FAIXAS_DA_PLANILHA_ORIGINAL.length - 1]!.fim);

  const cedo = FAIXAS_DA_PLANILHA_ORIGINAL[0]!.inicio;
  const tarde = FAIXAS_DA_PLANILHA_ORIGINAL[FAIXAS_DA_PLANILHA_ORIGINAL.length - 1]!.fim;

  for (const bloco of blocos) {
    const inicio = Math.max(VIRADA_DO_DIA, Math.min(FIM_DO_DIA, bloco.inicio));
    const fim = Math.max(VIRADA_DO_DIA, Math.min(FIM_DO_DIA, bloco.fim));
    if (fim <= inicio) continue;
    bordas.add(inicio);
    bordas.add(fim);
    if (inicio < cedo) for (let m = VIRADA_DO_DIA; m <= cedo; m += 60) bordas.add(m);
    if (fim > tarde) for (let m = tarde; m <= FIM_DO_DIA; m += 60) bordas.add(m);
  }

  const ordenadas = [...bordas].sort((a, b) => a - b);
  const linhas: LinhaDeHorario[] = [];
  for (let i = 0; i < ordenadas.length - 1; i += 1) {
    const inicio = ordenadas[i]!;
    linhas.push({ inicio, fim: ordenadas[i + 1]!, rotulo: rotuloDeMinutos(inicio) });
  }
  return linhas;
}

function preencherFaixaDeBlocos(
  ws: Worksheet,
  blocosDoDia: Bloco[],
  linhas: LinhaDeHorario[],
  faixa: "diario" | "alternativo",
): void {
  const colunas = DIA.faixas[faixa];
  const blocos = blocosDoDia.filter((b) => b.faixa === faixa).sort((a, b) => a.inicio - b.inicio);
  let indice = 0;

  while (indice < linhas.length) {
    const linha = DIA.primeiraLinhaDeHorario + indice;
    const inicio = linhas[indice]!.inicio;
    const bloco = blocos.find((b) => Math.max(VIRADA_DO_DIA, b.inicio) === inicio);

    if (bloco) {
      const fim = Math.min(FIM_DO_DIA, bloco.fim);
      let ultimoIndice = linhas.findIndex((l) => l.fim === fim);
      if (ultimoIndice < indice) ultimoIndice = indice;
      const linhaFinal = DIA.primeiraLinhaDeHorario + ultimoIndice;
      const quantidade = ultimoIndice - indice + 1;
      mesclar(ws, [linha, colunas.inicio], [linhaFinal, colunas.fim]);
      celula(ws, linha, colunas.inicio, {
        texto: textoDoBloco(bloco),
        alinhamento: "center",
        vertical: quantidade > 1 ? "middle" : "top",
        tamanho: tamanhoDoBloco(quantidade, bloco.texto),
        riscado: bloco.estado === "feito" || bloco.estado === "nao-feito",
        italico: bloco.estado === "adiado",
        quebrar: true,
      });
      indice = ultimoIndice + 1;
    } else {
      mesclar(ws, [linha, colunas.inicio], [linha, colunas.fim]);
      indice += 1;
    }
  }
}

function textoDoBloco(bloco: Bloco): string {
  if (bloco.estado === "nao-feito" && bloco.motivo) return `${bloco.texto} — não fiz: ${bloco.motivo}`;
  if (bloco.estado === "adiado") return `${bloco.texto} (adiado)`;
  return bloco.texto;
}

function montarAbaDoDia(ws: Worksheet, planner: Planner, semana: Semana, data: DataISO): void {
  const dia = semana.dias[data] ?? criarDia(data);
  // O dia como a pessoa o vê: os compromissos que se repetem saem na planilha.
  const blocos = blocosDoDia(planner, data);
  const linhas = linhasDaAbaDoDia(blocos);
  const ultimaLinhaDeHorario = DIA.primeiraLinhaDeHorario + linhas.length - 1;
  const ultimaLinha = ultimaLinhaDeHorario + 1;

  ws.views = [{ showGridLines: false, zoomScale: 80 }];
  // fitToPage: sem isso a última faixa escorrega para uma segunda folha.
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };
  definirLarguras(ws, LARGURAS_DIA);
  for (let linha = 2; linha <= ultimaLinhaDeHorario; linha += 1) ws.getRow(linha).height = 15;

  molduraEscura(ws, ultimaLinha, DIA.ultimaColuna, DIA.colunasDaMoldura);

  // Painel esquerdo: horários, planejamento diário e alternativo.
  grade(ws, [2, 2], [ultimaLinhaDeHorario, 11], { papel: true });

  mesclar(ws, [2, 2], [2, 7]);
  celula(ws, 2, 2, { texto: `Mês: ${nomeDoMes(mesDaData(data)).toUpperCase()}`, papel: true });
  mesclar(ws, [2, 8], [2, 11]);
  const titulo = (dia.titulo ?? "").trim();
  celula(ws, 2, 8, { texto: `Dia: ${formatarDataBR(data)}${titulo ? ` — ${titulo}` : ""}`, papel: true });

  celula(ws, DIA.linhaBandas, 2, { faixa: true });
  mesclar(ws, [DIA.linhaBandas, 3], [DIA.linhaBandas, 7]);
  celula(ws, DIA.linhaBandas, 3, { texto: ROTULOS.planejamentoDiario, faixa: true });
  mesclar(ws, [DIA.linhaBandas, 8], [DIA.linhaBandas, 11]);
  celula(ws, DIA.linhaBandas, 8, { texto: ROTULOS.planejamentoAlternativo, faixa: true });

  linhas.forEach((faixa, indice) => {
    celula(ws, DIA.primeiraLinhaDeHorario + indice, DIA.colunasDaMoldura[0] + 1, {
      texto: faixa.rotulo,
      papel: true,
    });
  });

  preencherFaixaDeBlocos(ws, blocos, linhas, "diario");
  preencherFaixaDeBlocos(ws, blocos, linhas, "alternativo");

  // Painel direito: anotações / diário — uma linha por linha da aba. O que não
  // couber vai todo para a última célula, com quebra: nada é cortado.
  grade(ws, [2, DIA.diario.coluna], [ultimaLinhaDeHorario, DIA.diario.colunaFim], { papel: true });
  mesclar(ws, [2, DIA.diario.coluna], [2, DIA.diario.colunaFim]);
  celula(ws, 2, DIA.diario.coluna, { texto: ROTULOS.diario, faixa: true, alinhamento: "center" });

  const linhasDoDiario = dia.diario.split("\n");
  const cabem = ultimaLinhaDeHorario - DIA.diario.primeiraLinha + 1;
  for (let linha = DIA.diario.primeiraLinha; linha <= ultimaLinhaDeHorario; linha += 1) {
    const posicao = linha - DIA.diario.primeiraLinha;
    const ultima = posicao === cabem - 1;
    const texto = ultima ? linhasDoDiario.slice(posicao).join("\n") : (linhasDoDiario[posicao] ?? "");
    mesclar(ws, [linha, DIA.diario.coluna], [linha, DIA.diario.colunaFim]);
    celula(ws, linha, DIA.diario.coluna, {
      texto,
      papel: true,
      ...(ultima && linhasDoDiario.length > cabem ? { quebrar: true } : {}),
    });
  }
}

function montarAbaDeMetas(
  ws: Worksheet,
  planner: Planner,
  semana: Semana,
  semanaId: SemanaId,
): void {
  ws.views = [{ showGridLines: false, zoomScale: 82 }];
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };
  definirLarguras(ws, LARGURAS_METAS);

  molduraEscura(ws, METAS.ultimaLinha, METAS.ultimaColuna, METAS.colunasDaMoldura);
  grade(ws, [2, 2], [30, 8], { papel: true });
  grade(ws, [2, 11], [30, 18], { papel: true });

  const mesId = mesDaSemana(semanaId);
  const semanasDoMesAtual = semanasDoMes(mesId);
  const primeira = semanasDoMesAtual[0];
  const ultima = semanasDoMesAtual[semanasDoMesAtual.length - 1];
  const indicadores = indicadoresDaSemana(planner, semanaId);

  // Título e período.
  mesclar(ws, [2, 2], [2, 8]);
  celula(ws, 2, 2, { texto: ROTULOS.tituloMetas, faixa: true, alinhamento: "center" });

  mesclar(ws, [3, 2], [3, 3]);
  celula(ws, 3, 2, { texto: ROTULOS.mes, papel: true });
  mesclar(ws, [3, 4], [3, 5]);
  celula(ws, 3, 4, { texto: ROTULOS.primeiraSemana, papel: true });
  mesclar(ws, [3, 6], [3, 8]);
  celula(ws, 3, 6, { texto: ROTULOS.ultimaSemana, papel: true });

  mesclar(ws, [4, 2], [4, 3]);
  celula(ws, 4, 2, { texto: semana.cabecalho.mes ?? nomeDoMes(mesId).toUpperCase(), papel: true });
  mesclar(ws, [4, 4], [4, 5]);
  celula(ws, 4, 4, {
    texto: semana.cabecalho.primeiraSemana ?? (primeira ? intervaloCurtoDaSemana(primeira) : ""),
    papel: true,
  });
  mesclar(ws, [4, 6], [4, 8]);
  celula(ws, 4, 6, {
    texto: semana.cabecalho.ultimaSemana ?? (ultima ? intervaloCurtoDaSemana(ultima) : ""),
    papel: true,
  });

  // Listas em duas colunas.
  mesclar(ws, [5, 2], [5, 5]);
  celula(ws, 5, 2, { texto: ROTULOS.compromissos, faixa: true, alinhamento: "center", quebrar: true });
  mesclar(ws, [5, 6], [5, 8]);
  celula(ws, 5, 6, { texto: ROTULOS.metasEPlanos, faixa: true, alinhamento: "center" });

  const compromissos = semana.compromissos.filter((c) => c.texto.trim());
  const metas = semana.metasEPlanos.filter((m) => m.texto.trim());

  for (let linha = METAS.primeiraLinhaDasListas; linha <= METAS.ultimaLinhaDasListas; linha += 1) {
    const indice = linha - METAS.primeiraLinhaDasListas;
    const compromisso = compromissos[indice];
    const meta = metas[indice];

    mesclar(ws, [linha, 2], [linha, 5]);
    celula(ws, linha, 2, {
      texto: compromisso
        ? compromisso.estado === "adiado"
          ? `${compromisso.texto} (adiado)`
          : compromisso.texto
        : "",
      papel: true,
      riscado: compromisso?.estado === "realizado",
    });

    mesclar(ws, [linha, 6], [linha, 8]);
    celula(ws, linha, 6, { texto: meta?.texto ?? "", papel: true, riscado: meta?.feito ?? false });
  }

  // Indicadores.
  mesclar(ws, [19, 2], [19, 3]);
  celula(ws, 19, 2, { texto: ROTULOS.indicadores, faixa: true });
  celula(ws, 19, 4, { texto: ROTULOS.metaMensal, faixa: true, alinhamento: "center", quebrar: true });
  celula(ws, 19, 5, { texto: ROTULOS.realizado, faixa: true, alinhamento: "center", quebrar: true });
  celula(ws, 19, 6, { texto: ROTULOS.metaSemanal, faixa: true, alinhamento: "center", quebrar: true });
  mesclar(ws, [19, 7], [19, 8]);
  celula(ws, 19, 7, {
    texto: ROTULOS.metaSemanalRealizado,
    faixa: true,
    alinhamento: "center",
    quebrar: true,
  });

  mesclar(ws, [20, 2], [21, 2]);
  celula(ws, 20, 2, { texto: ROTULOS.linhaCompromissos, papel: true });
  celula(ws, 20, 3, { texto: ROTULOS.realizados, papel: true });
  celula(ws, 21, 3, { texto: ROTULOS.adiados, papel: true });

  const linhasDeIndicador = [
    { linha: 20, campo: "realizados" as const },
    { linha: 21, campo: "adiados" as const },
  ];
  for (const { linha, campo } of linhasDeIndicador) {
    celula(ws, linha, 4, {
      texto: indicadores.metaMensal[campo] ?? "-",
      meta: true,
      alinhamento: "center",
    });
    celula(ws, linha, 5, { texto: indicadores.mes[campo], papel: true, alinhamento: "center" });
    celula(ws, linha, 6, {
      texto: indicadores.metaSemanal[campo] ?? "-",
      meta: true,
      alinhamento: "center",
    });
    mesclar(ws, [linha, 7], [linha, 8]);
    celula(ws, linha, 7, { texto: indicadores.semana[campo], papel: true, alinhamento: "center" });
  }

  // Compromissos adiados.
  mesclar(ws, [22, 2], [22, 7]);
  celula(ws, 22, 2, { texto: ROTULOS.compromissosAdiados, faixa: true, alinhamento: "center" });
  celula(ws, 22, 8, { texto: ROTULOS.prazo, faixa: true, alinhamento: "center" });

  const adiados = semana.adiados.filter((a) => a.texto.trim());
  for (let linha = METAS.primeiraLinhaAdiados; linha <= METAS.ultimaLinhaAdiados; linha += 1) {
    const adiado = adiados[linha - METAS.primeiraLinhaAdiados];
    mesclar(ws, [linha, 2], [linha, 7]);
    celula(ws, linha, 2, {
      texto: adiado ? (adiado.herdadoDe ? `${adiado.texto} (semana passada)` : adiado.texto) : "",
      papel: true,
      riscado: adiado?.resolvido ?? false,
    });
    celula(ws, linha, 8, {
      texto: adiado?.prazo ? formatarDataBR(adiado.prazo) : "",
      papel: true,
      alinhamento: "center",
    });
  }

  // Outras metas.
  mesclar(ws, [27, 2], [27, 8]);
  celula(ws, 27, 2, {
    texto: `Outras Metas Pessoais ou da ${planner.perfil.rotuloDupla || "Dupla"}`,
    faixa: true,
    alinhamento: "center",
  });
  const outras = semana.outrasMetas.filter((o) => o.texto.trim());
  for (let linha = METAS.primeiraLinhaOutras; linha <= METAS.ultimaLinhaOutras; linha += 1) {
    const outra = outras[linha - METAS.primeiraLinhaOutras];
    mesclar(ws, [linha, 2], [linha, 8]);
    celula(ws, linha, 2, { texto: outra?.texto ?? "", papel: true, riscado: outra?.feito ?? false });
  }

  // Lista de tarefas (painel direito).
  mesclar(ws, [2, 11], [2, 18]);
  celula(ws, 2, 11, { texto: ROTULOS.tarefas, faixa: true, alinhamento: "center" });
  for (const coluna of METAS.tarefas.colunas) {
    mesclar(ws, [3, coluna.inicio], [3, coluna.fim]);
    celula(ws, 3, coluna.inicio, { texto: coluna.rotulo, papel: true, alinhamento: "center" });
  }

  const tarefas = linhasDeTarefas(semana);
  for (let linha = METAS.tarefas.primeiraLinha; linha <= METAS.tarefas.ultimaLinha; linha += 1) {
    const tarefa = tarefas[linha - METAS.tarefas.primeiraLinha];
    const valores = [tarefa?.oQue, tarefa?.como, tarefa?.quando, tarefa?.comQuem];
    METAS.tarefas.colunas.forEach((coluna, indice) => {
      mesclar(ws, [linha, coluna.inicio], [linha, coluna.fim]);
      celula(ws, linha, coluna.inicio, {
        texto: valores[indice] ?? "",
        papel: true,
        riscado: tarefa?.feito ?? false,
      });
    });
  }
}

/** "seg_04Mai_dom_10Mai_Rani.xlsx" — o padrão de nome do próprio usuário. */
export function nomeDoArquivo(planner: Planner, semanaId: SemanaId): string {
  const dias = diasDaSemana(semanaId);
  const primeiro = dias[0]!;
  const ultimo = dias[6]!;
  const marca = (data: DataISO) => {
    const d = deISO(data);
    const abreviacao = ABREVIACOES_DIAS[slugDoDia(data)].toLowerCase();
    return `${abreviacao}_${d.getDate()}${ABREVIACAO_DO_MES[d.getMonth()]}`;
  };
  const nome = planner.perfil.nome.trim().replace(/\s+/g, "-");
  return `${marca(primeiro)}_${marca(ultimo)}${nome ? `_${nome}` : ""}.xlsx`;
}

export async function exportarSemana(planner: Planner, semanaId: SemanaId): Promise<ArrayBuffer> {
  const ExcelJS = await carregarExcel();
  const livro: Workbook = new ExcelJS.Workbook();
  livro.creator = "iPlanner";
  livro.created = deISO(semanaId);

  const semana = planner.semanas[semanaId] ?? criarSemana(semanaId);

  montarAbaDeMetas(livro.addWorksheet(ABA_METAS), planner, semana, semanaId);
  diasDaSemana(semanaId).forEach((data, indice) => {
    montarAbaDoDia(livro.addWorksheet(ABAS_DOS_DIAS[indice]!), planner, semana, data);
  });

  return (await livro.xlsx.writeBuffer()) as ArrayBuffer;
}
