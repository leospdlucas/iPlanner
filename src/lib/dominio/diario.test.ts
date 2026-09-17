import { describe, expect, it } from "vitest";

import { inserirBloco } from "./blocos";
import {
  exportarTextoDoDiario,
  marcarComoRelida,
  nomeDoArquivoDoDiario,
  procurarNoDiario,
  releituraDaSemana,
  releituraDoMes,
  semanaParaReler,
  separarRegistro,
  sumarioDoDiario,
} from "./diario";
import { FAIXAS_PLANILHA } from "./horarios";
import { atualizarDia, atualizarSemana, criarPlanner, garantirSemana, marcarEstadoDoBloco, pegarDia } from "./planner";
import type { Planner } from "./tipos";

const SEMANA = "2026-09-14"; // segunda
const QUINTA = "2026-09-17";
const DOMINGO = "2026-09-20";

function comDiario(planner: Planner, data: string, diario: string, titulo?: string): Planner {
  return atualizarDia(planner, data, (dia) => ({ ...dia, diario, ...(titulo ? { titulo } : {}) }));
}

function comBlocoNaoFeito(planner: Planner, data: string, texto: string, motivo: string): Planner {
  let id = "";
  const comBloco = atualizarDia(planner, data, (dia) => {
    const r = inserirBloco(dia, { faixa: "diario", inicio: 870, fim: 900, texto }, FAIXAS_PLANILHA);
    id = r!.bloco.id;
    return r!.dia;
  });
  return marcarEstadoDoBloco(comBloco, data, id, "nao-feito", motivo);
}

describe("releitura do diário", () => {
  it("tira as linhas automáticas de 'não fiz' do texto e as junta à parte", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comDiario(planner, QUINTA, "Dia cheio.\nConsegui ir ao horti fruti.");
    planner = comBlocoNaoFeito(planner, QUINTA, "lavar a louça", "saiu do meu horário");

    expect(pegarDia(planner, QUINTA)?.diario).toContain("lavar a louça — não fiz: saiu do meu horário");
    const folha = separarRegistro(pegarDia(planner, QUINTA), QUINTA);
    expect(folha.texto).toBe("Dia cheio.\nConsegui ir ao horti fruti.");
    expect(folha.naoFiz).toEqual([{ texto: "lavar a louça", motivo: "saiu do meu horário" }]);
    expect(folha.escrito).toBe(true);
  });

  it("um dia só com 'não fiz' não conta como escrito", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comBlocoNaoFeito(planner, QUINTA, "correr", "choveu");
    expect(separarRegistro(pegarDia(planner, QUINTA), QUINTA).escrito).toBe(false);
  });

  it("a semana para no dia em curso e traz a avaliação", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comDiario(planner, "2026-09-14", "segunda", "Começo");
    planner = comDiario(planner, QUINTA, "quinta");
    planner = atualizarSemana(planner, SEMANA, (s) => ({ ...s, avaliacao: "  foi boa  " }));

    const releitura = releituraDaSemana(planner, SEMANA, QUINTA);
    expect(releitura.dias.map((d) => d.data)).toEqual(["2026-09-14", "2026-09-15", "2026-09-16", QUINTA]);
    expect(releitura.diasEscritos).toBe(2);
    expect(releitura.avaliacao).toBe("foi boa");
    expect(releitura.dias[0]?.titulo).toBe("Começo");
  });

  it("o mês segue a regra da quinta-feira", () => {
    const planner = criarPlanner();
    // Setembro de 2026: a semana de 28/09 tem quinta em 01/10 e é de outubro.
    const semanas = releituraDoMes(planner, "2026-09", "2026-12-31").map((s) => s.semanaId);
    expect(semanas).toEqual(["2026-08-31", "2026-09-07", "2026-09-14", "2026-09-21"]);
  });

  it("o sumário conta dias escritos e avaliações por mês, do mais novo ao mais antigo", () => {
    let planner = garantirSemana(garantirSemana(criarPlanner(), SEMANA), "2026-10-05");
    planner = comDiario(planner, QUINTA, "a");
    planner = comDiario(planner, DOMINGO, "", "só título");
    planner = comDiario(planner, "2026-10-06", "b");
    planner = atualizarSemana(planner, SEMANA, (s) => ({ ...s, avaliacao: "x" }));

    expect(sumarioDoDiario(planner)).toEqual([
      { mes: "2026-10", diasEscritos: 1, avaliacoes: 0 },
      { mes: "2026-09", diasEscritos: 2, avaliacoes: 1 },
    ]);
  });
});

describe("busca no diário", () => {
  it("ignora acentos e maiúsculas e devolve o trecho original", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comDiario(planner, QUINTA, "Hoje teve REUNIÃO do conselho, e depois a reunião da ala.");
    const achados = procurarNoDiario(planner, "reuniao");
    expect(achados).toHaveLength(2);
    expect(achados[0]?.achado).toBe("REUNIÃO");
    expect(achados[1]?.achado).toBe("reunião");
    expect(achados[0]?.data).toBe(QUINTA);
  });

  it("procura também no título e na avaliação, e não busca termos de uma letra", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comDiario(planner, QUINTA, "", "Batismo do Pedro");
    planner = atualizarSemana(planner, SEMANA, (s) => ({ ...s, avaliacao: "o batismo foi lindo" }));
    const onde = procurarNoDiario(planner, "batismo").map((a) => a.onde).sort();
    expect(onde).toEqual(["avaliacao", "titulo"]);
    expect(procurarNoDiario(planner, "b")).toEqual([]);
  });
});

describe("a fita do fim da semana", () => {
  it("aponta a semana anterior escrita e some depois de relida", () => {
    let planner = garantirSemana(garantirSemana(criarPlanner(), SEMANA), "2026-09-21");
    planner = comDiario(planner, QUINTA, "algo");
    expect(semanaParaReler(planner, "2026-09-22")).toBe(SEMANA);
    planner = marcarComoRelida(planner, SEMANA);
    expect(semanaParaReler(planner, "2026-09-22")).toBeNull();
  });

  it("no domingo, só aparece quando o próprio domingo já tem registro", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = comDiario(planner, QUINTA, "algo");
    expect(semanaParaReler(planner, DOMINGO)).toBeNull();
    planner = comDiario(planner, DOMINGO, "fim de semana");
    expect(semanaParaReler(planner, DOMINGO)).toBe(SEMANA);
  });

  it("semana sem nada escrito não pede releitura", () => {
    const planner = garantirSemana(garantirSemana(criarPlanner(), SEMANA), "2026-09-21");
    expect(semanaParaReler(planner, "2026-09-22")).toBeNull();
  });

  it("relida nunca volta atrás", () => {
    let planner = marcarComoRelida(criarPlanner(), "2026-09-21");
    planner = marcarComoRelida(planner, SEMANA);
    expect(planner.diarioRelidoAte).toBe("2026-09-21");
  });
});

describe("texto do diário", () => {
  it("monta o .txt da semana com cabeçalho, avaliação e 'não fiz'", () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = { ...planner, perfil: { ...planner.perfil, nome: "Rani" } };
    planner = comDiario(planner, QUINTA, "Dia cheio.", "Quinta boa");
    planner = comBlocoNaoFeito(planner, QUINTA, "lavar a louça", "saiu do meu horário");
    planner = atualizarSemana(planner, SEMANA, (s) => ({ ...s, avaliacao: "Cumpri quase tudo." }));

    const texto = exportarTextoDoDiario(planner, { semana: SEMANA }, DOMINGO);
    expect(texto).toContain("Diário — Rani");
    expect(texto).toContain("Semana de 14/09/2026 a 20/09/2026");
    expect(texto).toContain("Avaliação da semana\n\nCumpri quase tudo.");
    expect(texto).toContain("Quinta-feira, 17/09/2026 — Quinta boa\n\nDia cheio.");
    expect(texto).toContain("não fiz: lavar a louça (saiu do meu horário)");
    expect(texto).not.toContain("— não fiz:");
  });

  it("nomeia os arquivos no padrão da planilha", () => {
    const planner = { ...criarPlanner(), perfil: { nome: "Rani Lucas", rotuloDupla: "Dupla" } };
    expect(nomeDoArquivoDoDiario(planner, { semana: SEMANA })).toBe("diario_seg_14Set_dom_20Set_Rani-Lucas.txt");
    expect(nomeDoArquivoDoDiario(planner, { mes: "2026-09" })).toBe("diario_Set2026_Rani-Lucas.txt");
    expect(nomeDoArquivoDoDiario(planner, "tudo")).toBe("diario_completo_Rani-Lucas.txt");
  });
});
