import { describe, expect, it } from "vitest";

import { apagarBloco, inserirBloco, moverBloco, definirTextoDoBloco } from "./blocos";
import { FAIXAS_PLANILHA } from "./horarios";
import {
  aplicarRotina,
  atualizarDia,
  copiarDia,
  criarPlanner,
  garantirSemana,
  limparDia,
  marcarEstadoDoBloco,
  pegarDia,
  pegarSemana,
  salvarDiaComoRotina,
} from "./planner";
import {
  apagarRecorrencia,
  atualizarDiaEfetivo,
  blocosDoDia,
  criarRecorrencia,
  descreverRegra,
  diaEfetivo,
  editarDesteDiaEmDiante,
  idDaOcorrencia,
  ocorreEm,
  pararDesteDiaEmDiante,
  proximasDatas,
  voltarAoPadrao,
} from "./recorrencias";
import type { Planner, Recorrencia, RegraDeRepeticao } from "./tipos";

// Setembro de 2026: domingo 20, 27; outubro 4, 11.
const DOM = "2026-09-20";
const DOM2 = "2026-09-27";
const DOM3 = "2026-10-04";
const HOJE = "2026-09-17"; // quinta
const TODO_DOMINGO: RegraDeRepeticao = { tipo: "semanal", intervalo: 1, dias: [7] };

function serie(regra: RegraDeRepeticao, desde = DOM, extra: Partial<Recorrencia> = {}): Recorrencia {
  return {
    id: "rec-igreja",
    versoes: [{ id: desde, desde, faixa: "diario", inicio: 600, fim: 720, texto: "Igreja", regra }],
    ...extra,
  };
}

function comSerie(regra: RegraDeRepeticao = TODO_DOMINGO, desde = DOM, extra: Partial<Recorrencia> = {}): Planner {
  return { ...criarPlanner(), recorrencias: [serie(regra, desde, extra)] };
}

function comBloco(planner: Planner, data: string, texto: string, inicio: number, fim: number) {
  let id = "";
  const p = atualizarDia(planner, data, (dia) => {
    const r = inserirBloco(dia, { faixa: "diario", inicio, fim, texto }, FAIXAS_PLANILHA)!;
    id = r.bloco.id;
    return r.dia;
  });
  return { planner: p, id };
}

const OCORRENCIA = idDaOcorrencia("rec-igreja", DOM);

describe("quando a série acontece", () => {
  it("toda semana no domingo, a partir do desde e até o ate", () => {
    const rec = serie(TODO_DOMINGO, DOM, { ate: DOM3 });
    expect(ocorreEm(rec, "2026-09-13")).toBeNull();
    expect(ocorreEm(rec, DOM)).not.toBeNull();
    expect(ocorreEm(rec, "2026-09-21")).toBeNull();
    expect(proximasDatas(rec, "2026-09-01", 10)).toEqual([DOM, DOM2, DOM3]);
  });

  it("a cada duas semanas conta pela semana, e dividir a série numa ocorrência não desloca as datas", () => {
    const regra: RegraDeRepeticao = { tipo: "semanal", intervalo: 2, dias: [1, 7] };
    const rec = serie(regra, "2026-09-18"); // uma sexta: a âncora é a semana dela
    const antes = proximasDatas(rec, "2026-09-18", 8);
    expect(antes.slice(0, 4)).toEqual(["2026-09-20", "2026-09-28", "2026-10-04", "2026-10-12"]);

    let planner: Planner = { ...criarPlanner(), recorrencias: [rec] };
    planner = editarDesteDiaEmDiante(planner, rec.id, "2026-10-12", {
      faixa: "diario",
      inicio: 600,
      fim: 720,
      texto: "Igreja (novo texto)",
      regra,
    });
    expect(proximasDatas(planner.recorrencias![0]!, "2026-09-18", 8)).toEqual(antes);
  });

  it("todo dia 31 cai no último dia dos meses curtos; e o 1º domingo e o último sábado", () => {
    const dia31 = serie({ tipo: "mensal", intervalo: 1, modo: "dia", dia: 31 }, "2026-01-31");
    expect(proximasDatas(dia31, "2026-01-01", 3)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);

    const primeiroDomingo = serie({ tipo: "mensal", intervalo: 1, modo: "posicao", ordem: 1, diaDaSemana: 7 }, "2026-09-01");
    expect(proximasDatas(primeiroDomingo, "2026-09-01", 2)).toEqual(["2026-09-06", "2026-10-04"]);

    const ultimoSabado = serie({ tipo: "mensal", intervalo: 1, modo: "posicao", ordem: -1, diaDaSemana: 6 }, "2026-09-01");
    expect(proximasDatas(ultimoSabado, "2026-09-01", 2)).toEqual(["2026-09-26", "2026-10-31"]);
  });

  it("uma regra malformada não gera nada (e não quebra)", () => {
    const quebrada = serie({ tipo: "semanal", intervalo: 0, dias: [] });
    expect(proximasDatas(quebrada, DOM, 3)).toEqual([]);
  });

  it("descreve a regra em português", () => {
    expect(descreverRegra(TODO_DOMINGO)).toBe("Toda semana, aos domingos");
    expect(descreverRegra({ tipo: "semanal", intervalo: 2, dias: [3, 1] })).toBe("A cada 2 semanas, às segundas e às quartas");
    expect(descreverRegra({ tipo: "mensal", intervalo: 1, modo: "posicao", ordem: 1, diaDaSemana: 7 })).toBe("Todo mês, no 1º domingo");
    expect(descreverRegra({ tipo: "diaria", intervalo: 1 })).toBe("Todo dia");
  });
});

describe("o dia efetivo", () => {
  it("mostra a ocorrência sem gravar nada no dia", () => {
    const planner = garantirSemana(comSerie(), "2026-09-14");
    expect(blocosDoDia(planner, DOM).map((b) => b.id)).toEqual([OCORRENCIA]);
    expect(pegarDia(planner, DOM)?.blocos).toEqual([]);
  });

  it("um bloco gravado no mesmo horário esconde a ocorrência e diz por quê", () => {
    const { planner } = comBloco(garantirSemana(comSerie(), "2026-09-14"), DOM, "café com a família", 660, 690);
    const efetivo = diaEfetivo(planner, DOM);
    expect(efetivo.dia.blocos.map((b) => b.texto)).toEqual(["café com a família"]);
    expect(efetivo.ocultas).toMatchObject([{ motivo: "sem-espaco" }]);
  });

  it("entre duas séries no mesmo horário vence a que começou antes, qualquer que seja a ordem da lista", () => {
    const a = serie(TODO_DOMINGO, "2026-09-06");
    const b: Recorrencia = { ...serie(TODO_DOMINGO, "2026-09-13"), id: "rec-almoco" };
    const um = { ...criarPlanner(), recorrencias: [a, b] };
    const outro = { ...criarPlanner(), recorrencias: [b, a] };
    expect(blocosDoDia(um, DOM).map((x) => x.recorrenciaId)).toEqual(["rec-igreja"]);
    expect(blocosDoDia(outro, DOM).map((x) => x.recorrenciaId)).toEqual(["rec-igreja"]);
  });
});

describe("editar um dia só", () => {
  it("mover a ocorrência grava só o horário daquele dia; mudar o texto da série ainda chega nele", () => {
    let planner = garantirSemana(comSerie(), "2026-09-14");
    planner = atualizarDiaEfetivo(planner, DOM, (dia) => moverBloco(dia, OCORRENCIA, { inicio: 660 }, FAIXAS_PLANILHA));

    const gravado = pegarDia(planner, DOM)!.blocos[0]!;
    expect(gravado).toMatchObject({ id: OCORRENCIA, recorrenciaId: "rec-igreja", inicio: 660, sobrescreve: { horario: true } });
    expect(blocosDoDia(planner, DOM2)[0]).toMatchObject({ inicio: 600 });

    planner = editarDesteDiaEmDiante(planner, "rec-igreja", DOM, {
      faixa: "diario",
      inicio: 600,
      fim: 720,
      texto: "Reunião sacramental",
      regra: TODO_DOMINGO,
    });
    // O dia de onde a edição partiu volta a seguir a série inteira.
    expect(blocosDoDia(planner, DOM)[0]).toMatchObject({ inicio: 600, texto: "Reunião sacramental" });
  });

  it("marcar feito grava só a marca: a série mudar de horário depois ainda chega ao dia", () => {
    let planner = garantirSemana(comSerie(), "2026-09-28");
    planner = marcarEstadoDoBloco(planner, DOM3, idDaOcorrencia("rec-igreja", DOM3), "feito");
    const gravado = pegarDia(planner, DOM3)!.blocos[0]!;
    expect(gravado.estado).toBe("feito");
    expect(gravado.sobrescreve).toBeUndefined();

    planner = editarDesteDiaEmDiante(planner, "rec-igreja", DOM2, {
      faixa: "diario",
      inicio: 540,
      fim: 660,
      texto: "Igreja",
      regra: TODO_DOMINGO,
    });
    expect(blocosDoDia(planner, DOM3)[0]).toMatchObject({ inicio: 540, estado: "feito" });
  });

  it("voltar o texto ao da série deixa de gravar o dia", () => {
    let planner = garantirSemana(comSerie(), "2026-09-14");
    planner = atualizarDiaEfetivo(planner, DOM, (dia) => definirTextoDoBloco(dia, OCORRENCIA, "Igreja e almoço"));
    expect(pegarDia(planner, DOM)!.blocos).toHaveLength(1);
    planner = atualizarDiaEfetivo(planner, DOM, (dia) => definirTextoDoBloco(dia, OCORRENCIA, "Igreja"));
    expect(pegarDia(planner, DOM)!.blocos).toHaveLength(0);
    expect(blocosDoDia(planner, DOM)[0]?.texto).toBe("Igreja");
  });

  it("apagar pula só aquele dia — mesmo depois de marcado — e voltar ao padrão traz de volta", () => {
    let planner = garantirSemana(comSerie(), "2026-09-14");
    planner = marcarEstadoDoBloco(planner, DOM, OCORRENCIA, "feito");
    planner = atualizarDiaEfetivo(planner, DOM, (dia) => apagarBloco(dia, OCORRENCIA));
    expect(blocosDoDia(planner, DOM)).toEqual([]);
    expect(diaEfetivo(planner, DOM).ocultas).toMatchObject([{ motivo: "pulada" }]);
    expect(blocosDoDia(planner, DOM2)).toHaveLength(1);

    planner = voltarAoPadrao(planner, "rec-igreja", DOM);
    expect(blocosDoDia(planner, DOM)[0]?.texto).toBe("Igreja");
  });

  it("copiar e limpar o dia não mexem nos compromissos que se repetem", () => {
    let planner = garantirSemana(comSerie(), "2026-09-14");
    planner = comBloco(planner, "2026-09-19", "faxina", 480, 540).planner;
    planner = copiarDia(planner, "2026-09-19", DOM);
    expect(blocosDoDia(planner, DOM).map((b) => b.texto).sort()).toEqual(["Igreja", "faxina"]);
    expect(pegarDia(planner, DOM)?.pulos).toBeUndefined();

    planner = limparDia(planner, DOM);
    expect(blocosDoDia(planner, DOM).map((b) => b.texto)).toEqual(["Igreja"]);
  });
});

describe("criar a série a partir de um bloco", () => {
  it("o bloco vira a ocorrência, e as cópias da rotina nos domingos seguintes saem", () => {
    let planner = garantirSemana(garantirSemana(criarPlanner(), "2026-09-14"), "2026-09-21");
    const origem = comBloco(planner, DOM, "Igreja", 600, 720);
    planner = comBloco(origem.planner, DOM2, "Igreja", 600, 720).planner;
    planner = comBloco(planner, "2026-09-23", "Igreja", 600, 720).planner; // quarta: não é da regra
    planner = salvarDiaComoRotina(planner, DOM);

    const criado = criarRecorrencia(planner, DOM, origem.id, TODO_DOMINGO, { hoje: HOJE })!;
    planner = criado.planner;

    expect(pegarDia(planner, DOM)!.blocos).toEqual([]);
    expect(pegarDia(planner, DOM2)!.blocos).toEqual([]);
    expect(blocosDoDia(planner, DOM2).map((b) => b.recorrenciaId)).toEqual([criado.id]);
    expect(pegarDia(planner, "2026-09-23")!.blocos).toHaveLength(1);
    expect(planner.rotina[7]).toEqual([]);
  });

  it("um bloco já marcado vira a ocorrência gravada, e a pendência acompanha o id novo", () => {
    let planner = garantirSemana(criarPlanner(), "2026-09-14");
    const origem = comBloco(planner, DOM, "Igreja", 600, 720);
    planner = marcarEstadoDoBloco(origem.planner, DOM, origem.id, "adiado");

    const criado = criarRecorrencia(planner, DOM, origem.id, TODO_DOMINGO, { hoje: HOJE })!;
    const idNovo = idDaOcorrencia(criado.id, DOM);
    expect(pegarDia(criado.planner, DOM)!.blocos[0]).toMatchObject({ id: idNovo, estado: "adiado" });
    expect(pegarSemana(criado.planner, "2026-09-14")!.adiados[0]?.blocoRef?.blocoId).toBe(idNovo);
  });

  it("um bloco do passado não reescreve as semanas vividas: a série começa a partir de hoje", () => {
    let planner = garantirSemana(criarPlanner(), "2026-09-07");
    const origem = comBloco(planner, "2026-09-13", "Igreja", 600, 720);
    const criado = criarRecorrencia(origem.planner, "2026-09-13", origem.id, TODO_DOMINGO, { hoje: HOJE })!;
    planner = criado.planner;
    expect(planner.recorrencias![0]!.versoes[0]!.desde).toBe(DOM);
    expect(pegarDia(planner, "2026-09-13")!.blocos).toHaveLength(1);
  });

  it("a rotina de uma semana nova não cobre a série", () => {
    let planner = garantirSemana(criarPlanner(), "2026-09-14");
    planner = comBloco(planner, DOM, "Igreja", 600, 720).planner;
    planner = comBloco(planner, DOM, "almoço", 720, 780).planner;
    planner = salvarDiaComoRotina(planner, DOM);
    planner = { ...planner, recorrencias: [serie(TODO_DOMINGO, DOM, { id: "outra" })] };
    planner = garantirSemana(planner, "2026-09-21");
    const domingo = pegarDia(planner, DOM2)!;
    expect(domingo.blocos.map((b) => b.texto)).toEqual(["almoço"]);
    expect(domingo.blocos[0]!.id).toBe(`rot-${DOM2}-diario-720`);
  });

  it("aplicar a rotina à mão respeita as ocorrências", () => {
    let planner = garantirSemana(comSerie(), "2026-09-14");
    planner = { ...planner, rotina: { ...planner.rotina, 7: [{ faixa: "diario", inicio: 570, fim: 660, texto: "estudar" }] } };
    planner = aplicarRotina(planner, DOM);
    const blocos = blocosDoDia(planner, DOM).sort((a, b) => a.inicio - b.inicio);
    expect(blocos.map((b) => [b.texto, b.inicio, b.fim])).toEqual([
      ["estudar", 570, 600],
      ["Igreja", 600, 720],
    ]);
  });
});

describe("parar e apagar", () => {
  it("parar deste dia em diante mantém o que já aconteceu", () => {
    let planner = comSerie(TODO_DOMINGO, "2026-09-06");
    planner = pararDesteDiaEmDiante(planner, "rec-igreja", DOM2);
    const rec = planner.recorrencias![0]!;
    expect(rec.ate).toBe("2026-09-26");
    expect(proximasDatas(rec, "2026-09-01", 10)).toEqual(["2026-09-06", "2026-09-13", DOM]);
  });

  it("apagar uma série que ainda não aconteceu some com ela; uma antiga só para de hoje em diante", () => {
    const nova = apagarRecorrencia(comSerie(TODO_DOMINGO, DOM), "rec-igreja", HOJE);
    expect(nova.recorrencias![0]!.apagada).toBe(true);
    const antiga = apagarRecorrencia(comSerie(TODO_DOMINGO, "2026-09-06"), "rec-igreja", HOJE);
    expect(antiga.recorrencias![0]!.ate).toBe("2026-09-16");
    expect(ocorreEm(antiga.recorrencias![0]!, "2026-09-13")).not.toBeNull();
  });
});

describe("rotina e recorrência no mesmo horário", () => {
  it("a série vence o bloco intocado da rotina, e ele fica listado (não some do arquivo)", () => {
    let planner = comSerie(); // Igreja, domingos 10h–12h
    planner = { ...planner, rotina: { ...planner.rotina, 7: [{ faixa: "diario", inicio: 600, fim: 660, texto: "estudar" }] } };
    // O aparelho aplicou a rotina antes de saber da série: o bloco fica gravado.
    planner = garantirSemana({ ...planner, recorrencias: [] }, "2026-09-14");
    planner = { ...planner, recorrencias: comSerie().recorrencias };

    const efetivo = diaEfetivo(planner, DOM);
    expect(efetivo.dia.blocos.map((b) => b.texto)).toEqual(["Igreja"]);
    expect(efetivo.ocultas).toMatchObject([{ motivo: "sem-espaco" }]);
    expect(efetivo.ocultas[0]?.recorrencia).toBeUndefined();
    expect(pegarDia(planner, DOM)?.blocos.map((b) => b.texto)).toEqual(["estudar"]);

    // E uma edição no dia não apaga o bloco escondido.
    const depois = atualizarDiaEfetivo(planner, DOM, (dia) => definirTextoDoBloco(dia, OCORRENCIA, "Igreja e almoço"));
    expect(pegarDia(depois, DOM)?.blocos.map((b) => b.texto).sort()).toEqual(["Igreja e almoço", "estudar"]);
  });
});
