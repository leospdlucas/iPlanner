import { describe, expect, it } from "vitest";

import { inserirBloco } from "@/lib/dominio/blocos";
import { FAIXAS_PLANILHA } from "@/lib/dominio/horarios";
import { adicionarCompromisso, removerCompromisso } from "@/lib/dominio/metas";
import { atualizarDia, atualizarSemana, criarPlanner, garantirSemana, pegarDia } from "@/lib/dominio/planner";
import type { Planner } from "@/lib/dominio/tipos";
import { carimbarMudancas } from "./carimbo";
import { iguais, mesclarPlanners } from "./mesclar";

const SEMANA = "2020-05-04";
const SEGUNDA = "2020-05-04";
const QUINTA = "2020-05-07";

/** Aplica uma edição já carimbada, como o store faz. */
function editar(planner: Planner, quando: number, mudar: (p: Planner) => Planner): Planner {
  return carimbarMudancas(planner, mudar(planner), quando);
}

function comBloco(planner: Planner, data: string, texto: string, inicio: number, fim: number): Planner {
  return atualizarDia(planner, data, (dia) => {
    const criado = inserirBloco(dia, { faixa: "diario", inicio, fim, texto }, FAIXAS_PLANILHA);
    return criado?.dia ?? dia;
  });
}

function base(): Planner {
  return carimbarMudancas(criarPlanner(), garantirSemana(criarPlanner(), SEMANA), 1_000);
}

function blocosDe(planner: Planner, data: string): string[] {
  return (pegarDia(planner, data)?.blocos ?? []).map((b) => b.texto).sort();
}

describe("carimbo", () => {
  it("marca a hora só no que mudou", () => {
    const inicial = base();
    const depois = editar(inicial, 2_000, (p) => comBloco(p, QUINTA, "aulas de inglês", 900, 1020));

    const bloco = pegarDia(depois, QUINTA)?.blocos[0];
    expect(bloco?.atualizadoEm).toBe(2_000);

    // Uma edição em outro dia não recarimba o bloco de quinta.
    const maisTarde = editar(depois, 3_000, (p) => comBloco(p, SEGUNDA, "TRABALHO", 540, 1080));
    expect(pegarDia(maisTarde, QUINTA)?.blocos[0]?.atualizadoEm).toBe(2_000);
    expect(pegarDia(maisTarde, SEGUNDA)?.blocos[0]?.atualizadoEm).toBe(3_000);
  });

  it("deixa lápide quando algo é apagado", () => {
    const comUm = editar(base(), 2_000, (p) => comBloco(p, QUINTA, "lavar a louça", 870, 900));
    const id = pegarDia(comUm, QUINTA)!.blocos[0]!.id;
    const semNada = editar(comUm, 4_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, blocos: [] })),
    );

    expect(pegarDia(semNada, QUINTA)?.removidos?.[id]).toBe(4_000);
  });
});

describe("mesclar dois aparelhos", () => {
  it("dias diferentes entram os dois", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, SEGUNDA, "TRABALHO", 540, 1080));
    const computador = editar(comum, 2_000, (p) => comBloco(p, QUINTA, "aulas de inglês", 900, 1020));
    const celular = editar(comum, 2_100, (p) => comBloco(p, "2020-05-08", "feira", 600, 660));

    const juntos = mesclarPlanners(computador, celular, 5_000);
    expect(blocosDe(juntos, SEGUNDA)).toEqual(["TRABALHO"]);
    expect(blocosDe(juntos, QUINTA)).toEqual(["aulas de inglês"]);
    expect(blocosDe(juntos, "2020-05-08")).toEqual(["feira"]);
  });

  it("no mesmo bloco, vence a edição mais recente — dos dois lados", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, QUINTA, "inglês", 900, 1020));
    const id = pegarDia(comum, QUINTA)!.blocos[0]!.id;

    const trocarTexto = (texto: string) => (p: Planner) =>
      atualizarDia(p, QUINTA, (dia) => ({
        ...dia,
        blocos: dia.blocos.map((b) => (b.id === id ? { ...b, texto } : b)),
      }));

    const computador = editar(comum, 2_000, trocarTexto("inglês — unidade 7"));
    const celular = editar(comum, 3_000, trocarTexto("inglês cancelado"));

    expect(blocosDe(mesclarPlanners(computador, celular, 5_000), QUINTA)).toEqual(["inglês cancelado"]);
    // A ordem dos argumentos não muda o resultado.
    expect(blocosDe(mesclarPlanners(celular, computador, 5_000), QUINTA)).toEqual(["inglês cancelado"]);
  });

  it("o que um apagou não volta pelo outro", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, QUINTA, "lanchar", 1050, 1080));
    const id = pegarDia(comum, QUINTA)!.blocos[0]!.id;

    const apagou = editar(comum, 3_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, blocos: [] })),
    );
    const intacto = comum; // o outro aparelho nem soube

    expect(blocosDe(mesclarPlanners(apagou, intacto, 5_000), QUINTA)).toEqual([]);
    expect(blocosDe(mesclarPlanners(intacto, apagou, 5_000), QUINTA)).toEqual([]);
    expect(pegarDia(mesclarPlanners(intacto, apagou, 5_000), QUINTA)?.removidos?.[id]).toBe(3_000);
  });

  it("mas volta se o outro aparelho editou depois de apagado", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, QUINTA, "lanchar", 1050, 1080));
    const id = pegarDia(comum, QUINTA)!.blocos[0]!.id;

    const apagou = editar(comum, 2_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, blocos: [] })),
    );
    const reescreveu = editar(comum, 4_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({
        ...dia,
        blocos: dia.blocos.map((b) => (b.id === id ? { ...b, texto: "lanchar com a dupla" } : b)),
      })),
    );

    expect(blocosDe(mesclarPlanners(apagou, reescreveu, 5_000), QUINTA)).toEqual(["lanchar com a dupla"]);
  });

  it("o diário fica com a versão mais nova", () => {
    const comum = base();
    const computador = editar(comum, 2_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, diario: "casas pedro fechada" })),
    );
    const celular = editar(comum, 2_500, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, diario: "casas pedro fechada; remarcar sábado" })),
    );

    const juntos = mesclarPlanners(computador, celular, 5_000);
    expect(pegarDia(juntos, QUINTA)?.diario).toBe("casas pedro fechada; remarcar sábado");
  });

  it("compromissos somam dos dois lados e somem quando removidos", () => {
    const comum = editar(base(), 1_500, (p) =>
      atualizarSemana(p, SEMANA, (s) => adicionarCompromisso(s, "ler 30 páginas")),
    );
    const computador = editar(comum, 2_000, (p) =>
      atualizarSemana(p, SEMANA, (s) => adicionarCompromisso(s, "estudar inglês")),
    );
    const celular = editar(comum, 2_200, (p) =>
      atualizarSemana(p, SEMANA, (s) => adicionarCompromisso(s, "caminhar")),
    );

    const juntos = mesclarPlanners(computador, celular, 5_000);
    expect(juntos.semanas[SEMANA]?.compromissos.map((c) => c.texto)).toEqual([
      "ler 30 páginas",
      "estudar inglês",
      "caminhar",
    ]);

    const idDoPrimeiro = comum.semanas[SEMANA]!.compromissos[0]!.id;
    const removeu = editar(juntos, 6_000, (p) =>
      atualizarSemana(p, SEMANA, (s) => removerCompromisso(s, idDoPrimeiro)),
    );
    const desatualizado = juntos;
    const depois = mesclarPlanners(removeu, desatualizado, 7_000);
    expect(depois.semanas[SEMANA]?.compromissos.map((c) => c.texto)).toEqual([
      "estudar inglês",
      "caminhar",
    ]);
  });

  it("semana que só existe num aparelho entra inteira", () => {
    const computador = editar(base(), 2_000, (p) => garantirSemana(p, "2020-05-11"));
    const celular = base();

    const juntos = mesclarPlanners(celular, computador, 5_000);
    expect(Object.keys(juntos.semanas).sort()).toEqual(["2020-05-04", "2020-05-11"]);
  });

  it("ajustes e perfil seguem o carimbo, não o acaso", () => {
    const comum = base();
    const computador = editar(comum, 2_000, (p) => ({
      ...p,
      ajustes: { ...p.ajustes, tema: "escuro" },
    }));
    const celular = editar(comum, 3_000, (p) => ({
      ...p,
      ajustes: { ...p.ajustes, tema: "claro" },
      perfil: { ...p.perfil, nome: "Rani" },
    }));

    const juntos = mesclarPlanners(computador, celular, 5_000);
    expect(juntos.ajustes.tema).toBe("claro");
    expect(juntos.perfil.nome).toBe("Rani");
  });

  it("mesclar de novo não muda mais nada (é estável)", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, SEGUNDA, "TRABALHO", 540, 1080));
    const computador = editar(comum, 2_000, (p) => comBloco(p, QUINTA, "inglês", 900, 1020));
    const celular = editar(comum, 2_200, (p) => comBloco(p, "2020-05-09", "feira", 600, 660));

    const uma = mesclarPlanners(computador, celular, 5_000);
    const outra = mesclarPlanners(uma, celular, 5_100);
    expect(iguais(uma, outra)).toBe(true);
  });

  it("lápide velha é podada para o arquivo não crescer para sempre", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, QUINTA, "antigo", 900, 930));
    const apagou = editar(comum, 2_000, (p) =>
      atualizarDia(p, QUINTA, (dia) => ({ ...dia, blocos: [] })),
    );

    const agora = 2_000 + 61 * 24 * 60 * 60 * 1000;
    const juntos = mesclarPlanners(apagou, apagou, agora);
    expect(pegarDia(juntos, QUINTA)?.removidos ?? {}).toEqual({});
  });
});
