import { describe, expect, it } from "vitest";

import { inserirBloco } from "@/lib/dominio/blocos";
import { FAIXAS_MEIA_HORA } from "@/lib/dominio/horarios";
import { atualizarDia, atualizarSemana, criarPlanner, garantirSemana, marcarEstadoDoBloco, pegarDia } from "@/lib/dominio/planner";
import { blocosDoDia, idDaOcorrencia } from "@/lib/dominio/recorrencias";
import type { Planner } from "@/lib/dominio/tipos";
import { exportarSemana, linhasDaAbaDoDia } from "./exportar";
import { importarPlanilha, juntarSemanaImportada, minutosDoRotulo } from "./importar";

const SEMANA = "2026-09-14";
const QUINTA = "2026-09-17";
const DOM = "2026-09-20";

function com(planner: Planner, data: string, texto: string, inicio: number, fim: number, faixa: "diario" | "alternativo" = "diario") {
  return atualizarDia(planner, data, (dia) => inserirBloco(dia, { faixa, inicio, fim, texto }, FAIXAS_MEIA_HORA)!.dia);
}

function textos(planner: Planner | { dias: Record<string, { blocos: { faixa: string; inicio: number; fim: number; texto: string }[] }> }, data: string) {
  const dia = "semanas" in planner ? pegarDia(planner as Planner, data) : planner.dias[data];
  return (dia?.blocos ?? []).map((b) => `${b.faixa}:${b.inicio}-${b.fim}:${b.texto}`).sort();
}

describe("a planilha com o dia de 24 horas", () => {
  it("só abre linhas extras quando o dia precisa", () => {
    expect(linhasDaAbaDoDia([])).toHaveLength(30);
    const comMadrugada = linhasDaAbaDoDia([{ id: "a", faixa: "diario", inicio: 1380, fim: 1560, texto: "estudar" }]);
    expect(comMadrugada.map((l) => l.rotulo).slice(-4)).toEqual(["00h", "1h", "2h", "3h"]);
    const cedo = linhasDaAbaDoDia([{ id: "b", faixa: "diario", inicio: 300, fim: 360, texto: "correr" }]);
    expect(cedo.map((l) => l.rotulo).slice(0, 4)).toEqual(["4h", "5h", "6h", "7h"]);
  });

  it("ida e volta: madrugada, começo da manhã e blocos que dividem a mesma linha", async () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = com(planner, QUINTA, "correr", 300, 360);
    planner = com(planner, QUINTA, "acordar", 420, 450);
    planner = com(planner, QUINTA, "café", 450, 480);
    planner = com(planner, QUINTA, "estudar para a prova", 1380, 1560);
    planner = com(planner, QUINTA, "remédio", 1560, 1590);
    planner = com(planner, QUINTA, "dormir", 1590, 1620);
    planner = atualizarDia(planner, QUINTA, (d) => ({
      ...d,
      titulo: "Véspera da prova",
      diario: Array.from({ length: 40 }, (_, i) => `linha ${i + 1}`).join("\n"),
    }));

    const arquivo = await exportarSemana(planner, SEMANA);
    const { semana } = await importarPlanilha(arquivo, "2030-01-07");

    expect(textos(semana, QUINTA)).toEqual(textos(planner, QUINTA));
    expect(semana.dias[QUINTA]?.titulo).toBe("Véspera da prova");
    expect(semana.dias[QUINTA]?.diario.split("\n")).toHaveLength(40);
  });

  it("lê os rótulos como a planilha real os guarda, em qualquer fuso", () => {
    expect(minutosDoRotulo("7h")).toBe(420);
    expect(minutosDoRotulo("09:30")).toBe(570);
    expect(minutosDoRotulo("00h")).toBe(1440);
    expect(minutosDoRotulo("3h")).toBe(1620);
    expect(minutosDoRotulo("4h")).toBe(240);
    expect(minutosDoRotulo(0.395833333)).toBe(570);
    expect(minutosDoRotulo(new Date(Date.UTC(1899, 11, 30, 9, 30)))).toBe(570);
    expect(minutosDoRotulo("Dia: 07/05")).toBeNull();
  });

  it("a recorrência sai na planilha e volta como ocorrência, não como bloco solto", async () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = {
      ...planner,
      recorrencias: [
        {
          id: "rec-igreja",
          versoes: [{ id: DOM, desde: DOM, faixa: "diario", inicio: 600, fim: 720, texto: "Igreja", regra: { tipo: "semanal", intervalo: 1, dias: [7] } }],
        },
      ],
    };
    planner = marcarEstadoDoBloco(planner, DOM, idDaOcorrencia("rec-igreja", DOM), "feito");
    planner = atualizarDia(planner, DOM, (d) => ({ ...d, pulos: { outra: { ativo: true } } }));
    planner = atualizarSemana(planner, SEMANA, (s) => ({ ...s, avaliacao: "boa semana" }));

    const resultado = await importarPlanilha(await exportarSemana(planner, SEMANA), "2030-01-07");
    expect(resultado.semana.dias[DOM]?.blocos.map((b) => b.texto)).toEqual(["Igreja"]);

    const juntado = juntarSemanaImportada(planner, resultado);
    expect(pegarDia(juntado, DOM)?.blocos).toMatchObject([{ id: idDaOcorrencia("rec-igreja", DOM), estado: "feito" }]);
    expect(blocosDoDia(juntado, DOM)).toHaveLength(1);
    expect(pegarDia(juntado, DOM)?.pulos).toEqual({ outra: { ativo: true } });
    expect(juntado.semanas[SEMANA]?.avaliacao).toBe("boa semana");
  });
});
