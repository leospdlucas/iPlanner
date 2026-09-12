/**
 * Ler uma planilha .xlsx de volta para dentro do app.
 *
 * Funciona com o arquivo que o próprio iPlanner exporta e — o que importa de
 * verdade — com as planilhas que a pessoa já tem guardadas, uma por semana.
 * Nada aqui lança exceção por diferença de formatação: o que não dá para
 * entender vira aviso, e o resto entra.
 */

import type { Cell, CellValue, Workbook, Worksheet } from "exceljs";

import { blocosDaFaixa, inserirBloco } from "@/lib/dominio/blocos";
import { diasDaSemana, lerDataBR, paraISO, semanaIdDe } from "@/lib/dominio/datas";
import { FAIXAS_PLANILHA } from "@/lib/dominio/horarios";
import { novoId } from "@/lib/dominio/id";
import { criarSemana } from "@/lib/dominio/planner";
import type {
  Adiado,
  Compromisso,
  DataISO,
  EstadoBloco,
  Faixa,
  Linha,
  MetasContagem,
  Semana,
  SemanaId,
  Tarefa,
} from "@/lib/dominio/tipos";
import { ABAS_DOS_DIAS, ABA_METAS, DIA, METAS } from "./layout";

export interface ResultadoDaImportacao {
  semanaId: SemanaId;
  semana: Semana;
  /** Metas mensais digitadas na planilha (vão para o planner, não para a semana). */
  metaMensal: MetasContagem | null;
  avisos: string[];
}

async function carregarExcel() {
  const modulo = await import("exceljs/dist/exceljs.min.js");
  return (modulo.default ?? modulo) as typeof import("exceljs");
}

function texto(valor: CellValue): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "string") return valor.trim();
  if (typeof valor === "number") return String(valor);
  if (typeof valor === "boolean") return valor ? "sim" : "";
  if (valor instanceof Date) return paraISO(valor);
  if (typeof valor === "object") {
    if ("richText" in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text).join("").trim();
    }
    if ("result" in valor) return texto((valor as { result?: CellValue }).result ?? null);
    if ("text" in valor) return String((valor as { text?: unknown }).text ?? "").trim();
  }
  return "";
}

/** Texto útil: o "0" das fórmulas da planilha original não é conteúdo. */
function textoLimpo(valor: CellValue): string {
  const bruto = texto(valor);
  return bruto === "0" ? "" : bruto;
}

function riscado(celula: Cell): boolean {
  return Boolean(celula.font?.strike);
}

/** Última linha de uma mesclagem vertical que começa nesta célula. */
function fimDaMesclagem(ws: Worksheet, linha: number, coluna: number, limite: number): number {
  const mestre = ws.getCell(linha, coluna);
  if (!mestre.isMerged) return linha;
  const enderecoMestre = mestre.master?.address ?? mestre.address;
  let atual = linha;
  while (atual + 1 <= limite) {
    const proxima = ws.getCell(atual + 1, coluna);
    if (!proxima.isMerged) break;
    if ((proxima.master?.address ?? proxima.address) !== enderecoMestre) break;
    atual += 1;
  }
  return atual;
}

function ehContinuacao(ws: Worksheet, linha: number, coluna: number): boolean {
  const celula = ws.getCell(linha, coluna);
  if (!celula.isMerged) return false;
  const mestre = celula.master?.address ?? celula.address;
  return mestre !== celula.address;
}

const MARCA_NAO_FIZ = /\s*—\s*não fiz:?\s*(.*)$/i;
const MARCA_ADIADO = /\s*\(adiado\)\s*$/i;

function interpretarTexto(bruto: string, celula: Cell): {
  texto: string;
  estado?: EstadoBloco;
  motivo?: string;
} {
  const naoFiz = MARCA_NAO_FIZ.exec(bruto);
  if (naoFiz) {
    return {
      texto: bruto.replace(MARCA_NAO_FIZ, "").trim(),
      estado: "nao-feito",
      ...(naoFiz[1]?.trim() ? { motivo: naoFiz[1].trim() } : {}),
    };
  }
  if (MARCA_ADIADO.test(bruto)) {
    return { texto: bruto.replace(MARCA_ADIADO, "").trim(), estado: "adiado" };
  }
  if (riscado(celula)) return { texto: bruto, estado: "feito" };
  return { texto: bruto };
}

function lerFaixaDeBlocos(ws: Worksheet, semana: Semana, data: DataISO, faixa: Faixa): void {
  const colunas = DIA.faixas[faixa];
  for (
    let linha = DIA.primeiraLinhaDeHorario;
    linha <= DIA.ultimaLinhaDeHorario;
    linha += 1
  ) {
    if (ehContinuacao(ws, linha, colunas.inicio)) continue;
    const celula = ws.getCell(linha, colunas.inicio);
    const bruto = textoLimpo(celula.value);
    if (!bruto) continue;

    const fim = fimDaMesclagem(ws, linha, colunas.inicio, DIA.ultimaLinhaDeHorario);
    const primeiraFaixa = FAIXAS_PLANILHA[linha - DIA.primeiraLinhaDeHorario];
    const ultimaFaixa = FAIXAS_PLANILHA[fim - DIA.primeiraLinhaDeHorario];
    if (!primeiraFaixa || !ultimaFaixa) continue;

    const interpretado = interpretarTexto(bruto, celula);
    const dia = semana.dias[data];
    if (!dia) continue;

    const resultado = inserirBloco(
      dia,
      {
        faixa,
        inicio: primeiraFaixa.inicio,
        fim: ultimaFaixa.fim,
        texto: interpretado.texto,
      },
      FAIXAS_PLANILHA,
    );
    if (!resultado) continue;

    const blocos = resultado.dia.blocos.map((b) =>
      b.id === resultado.bloco.id
        ? {
            ...b,
            ...(interpretado.estado ? { estado: interpretado.estado } : {}),
            ...(interpretado.motivo ? { motivo: interpretado.motivo } : {}),
          }
        : b,
    );
    semana.dias[data] = { ...resultado.dia, blocos };
  }
}

function lerDiario(ws: Worksheet, semana: Semana, data: DataISO): void {
  const linhas: string[] = [];
  for (let linha = DIA.diario.primeiraLinha; linha <= DIA.diario.ultimaLinha; linha += 1) {
    if (ehContinuacao(ws, linha, DIA.diario.coluna)) {
      linhas.push("");
      continue;
    }
    linhas.push(textoLimpo(ws.getCell(linha, DIA.diario.coluna).value));
  }
  while (linhas.length && !linhas[linhas.length - 1]) linhas.pop();
  const dia = semana.dias[data];
  if (dia) semana.dias[data] = { ...dia, diario: linhas.join("\n") };
}

function lerNumero(valor: CellValue): number | null {
  const bruto = texto(valor);
  if (!bruto || bruto === "-" || bruto === "–") return null;
  const numero = Number(bruto.replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

function lerAbaDeMetas(ws: Worksheet, semana: Semana): MetasContagem | null {
  const cabecalho: Semana["cabecalho"] = {};
  const mes = textoLimpo(ws.getCell(METAS.linhaValores, 2).value);
  const primeira = textoLimpo(ws.getCell(METAS.linhaValores, 4).value);
  const ultima = textoLimpo(ws.getCell(METAS.linhaValores, 6).value);
  if (mes) cabecalho.mes = mes;
  if (primeira) cabecalho.primeiraSemana = primeira;
  if (ultima) cabecalho.ultimaSemana = ultima;
  semana.cabecalho = cabecalho;

  const compromissos: Compromisso[] = [];
  const metasEPlanos: Linha[] = [];
  for (
    let linha = METAS.primeiraLinhaDasListas;
    linha <= METAS.ultimaLinhaDasListas;
    linha += 1
  ) {
    const celulaCompromisso = ws.getCell(linha, 2);
    const textoCompromisso = textoLimpo(celulaCompromisso.value);
    if (textoCompromisso) {
      const adiado = MARCA_ADIADO.test(textoCompromisso);
      compromissos.push({
        id: novoId("com"),
        texto: textoCompromisso.replace(MARCA_ADIADO, "").trim(),
        estado: adiado ? "adiado" : riscado(celulaCompromisso) ? "realizado" : "aberto",
      });
    }

    const celulaMeta = ws.getCell(linha, 6);
    const textoMeta = textoLimpo(celulaMeta.value);
    if (textoMeta) {
      metasEPlanos.push({ id: novoId("lin"), texto: textoMeta, feito: riscado(celulaMeta) });
    }
  }
  semana.compromissos = compromissos;
  semana.metasEPlanos = metasEPlanos;

  semana.metaSemanal = {
    realizados: lerNumero(ws.getCell(METAS.linhaRealizados, 6).value),
    adiados: lerNumero(ws.getCell(METAS.linhaAdiados, 6).value),
  };
  const metaMensal: MetasContagem = {
    realizados: lerNumero(ws.getCell(METAS.linhaRealizados, 4).value),
    adiados: lerNumero(ws.getCell(METAS.linhaAdiados, 4).value),
  };

  const adiados: Adiado[] = [];
  for (let linha = METAS.primeiraLinhaAdiados; linha <= METAS.ultimaLinhaAdiados; linha += 1) {
    const celula = ws.getCell(linha, 2);
    const bruto = textoLimpo(celula.value);
    if (!bruto) continue;
    const herdado = /\(semana passada\)\s*$/i.test(bruto);
    const prazoBruto = textoLimpo(ws.getCell(linha, 8).value);
    adiados.push({
      id: novoId("adi"),
      texto: bruto.replace(/\s*\(semana passada\)\s*$/i, "").trim(),
      prazo: prazoBruto ? (lerDataBR(prazoBruto) ?? null) : null,
      resolvido: riscado(celula),
      ...(herdado ? { herdadoDe: "importado" } : {}),
    });
  }
  semana.adiados = adiados;

  const outras: Linha[] = [];
  for (let linha = METAS.primeiraLinhaOutras; linha <= METAS.ultimaLinhaOutras; linha += 1) {
    const celula = ws.getCell(linha, 2);
    const bruto = textoLimpo(celula.value);
    if (bruto) outras.push({ id: novoId("lin"), texto: bruto, feito: riscado(celula) });
  }
  semana.outrasMetas = outras;

  // Lista de tarefas: o que repete um compromisso vira linha espelhada.
  const tarefas: Tarefa[] = [];
  for (
    let linha = METAS.tarefas.primeiraLinha;
    linha <= METAS.tarefas.ultimaLinha;
    linha += 1
  ) {
    const [colunaOQue, colunaComo, colunaQuando, colunaComQuem] = METAS.tarefas.colunas;
    const oQue = textoLimpo(ws.getCell(linha, colunaOQue!.inicio).value);
    const como = textoLimpo(ws.getCell(linha, colunaComo!.inicio).value);
    const quando = textoLimpo(ws.getCell(linha, colunaQuando!.inicio).value);
    const comQuem = textoLimpo(ws.getCell(linha, colunaComQuem!.inicio).value);
    if (!oQue && !como && !quando && !comQuem) continue;

    const espelhado = compromissos.find((c) => c.texto === oQue);
    tarefas.push({
      id: novoId("tar"),
      oQue: espelhado ? "" : oQue,
      como,
      quando,
      comQuem,
      feito: riscado(ws.getCell(linha, colunaOQue!.inicio)),
      ...(espelhado ? { compromissoId: espelhado.id } : {}),
    });
  }
  semana.tarefas = tarefas;

  return metaMensal.realizados === null && metaMensal.adiados === null ? null : metaMensal;
}

function acharAba(livro: Workbook, nome: string): Worksheet | undefined {
  const alvo = nome.trim().toLowerCase();
  return livro.worksheets.find((ws) => ws.name.trim().toLowerCase() === alvo);
}

export async function importarPlanilha(
  dados: ArrayBuffer,
  semanaPadrao: SemanaId,
): Promise<ResultadoDaImportacao> {
  const ExcelJS = await carregarExcel();
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(dados);
  const avisos: string[] = [];

  // A semana sai do primeiro "Dia: dd/mm/aaaa" que existir nas abas de dia.
  let semanaId = semanaPadrao;
  let achouData = false;
  for (const nome of ABAS_DOS_DIAS) {
    const ws = acharAba(livro, nome);
    if (!ws) continue;
    const bruto = texto(ws.getCell(DIA.linhaCabecalho, 8).value).replace(/^dia:\s*/i, "");
    const data = bruto ? lerDataBR(bruto) : null;
    if (data) {
      semanaId = semanaIdDe(data);
      achouData = true;
      break;
    }
  }
  if (!achouData) {
    avisos.push(
      "Nenhuma data escrita em \"Dia:\" — a planilha entrou na semana que estava aberta.",
    );
  }

  const semana = criarSemana(semanaId);
  const datas = diasDaSemana(semanaId);

  ABAS_DOS_DIAS.forEach((nome, indice) => {
    const ws = acharAba(livro, nome);
    const data = datas[indice];
    if (!ws || !data) {
      if (!ws) avisos.push(`A aba "${nome}" não estava no arquivo.`);
      return;
    }
    lerFaixaDeBlocos(ws, semana, data, "diario");
    lerFaixaDeBlocos(ws, semana, data, "alternativo");
    lerDiario(ws, semana, data);
  });

  const abaDeMetas = acharAba(livro, ABA_METAS);
  const metaMensal = abaDeMetas ? lerAbaDeMetas(abaDeMetas, semana) : null;
  if (!abaDeMetas) avisos.push(`A aba "${ABA_METAS}" não estava no arquivo.`);

  const totalDeBlocos = datas.reduce(
    (soma, data) =>
      soma +
      (semana.dias[data] ? blocosDaFaixa(semana.dias[data], "diario").length : 0) +
      (semana.dias[data] ? blocosDaFaixa(semana.dias[data], "alternativo").length : 0),
    0,
  );
  if (totalDeBlocos === 0 && semana.compromissos.length === 0) {
    avisos.push("Não encontrei blocos nem compromissos: confira se o arquivo é um planner.");
  }

  return { semanaId, semana, metaMensal, avisos };
}
