import { describe, expect, it } from "vitest";

import { apagarBloco, inserirBloco } from "@/lib/dominio/blocos";
import { FAIXAS_PLANILHA } from "@/lib/dominio/horarios";
import {
  ESQUEMA_ATUAL,
  atualizarDia,
  atualizarSemana,
  criarPlanner,
  garantirSemana,
  marcarEstadoDoBloco,
  pegarDia,
} from "@/lib/dominio/planner";
import {
  atualizarDiaEfetivo,
  blocosDoDia,
  editarDesteDiaEmDiante,
  idDaOcorrencia,
  pararDesteDiaEmDiante,
  proximasDatas,
  voltarAoPadrao,
} from "@/lib/dominio/recorrencias";
import type { Planner, RegraDeRepeticao } from "@/lib/dominio/tipos";
import { reverter } from "@/lib/estado/reverter";
import { carimbarMudancas } from "./carimbo";
import { jsonCanonico } from "./json";
import { iguais, mesclarPlanners } from "./mesclar";

const SEMANA = "2026-09-14";
const QUINTA = "2026-09-17";
const DOM = "2026-09-20";
const TODO_DOMINGO: RegraDeRepeticao = { tipo: "semanal", intervalo: 1, dias: [7] };

function editar(planner: Planner, quando: number, mudar: (p: Planner) => Planner): Planner {
  return carimbarMudancas(planner, mudar(planner), quando);
}

function base(): Planner {
  return carimbarMudancas(criarPlanner(), garantirSemana(criarPlanner(), SEMANA), 1_000);
}

function comBloco(planner: Planner, data: string, texto: string, inicio = 900, fim = 960): Planner {
  return atualizarDia(planner, data, (dia) => inserirBloco(dia, { faixa: "diario", inicio, fim, texto }, FAIXAS_PLANILHA)!.dia);
}

function comIgreja(planner: Planner): Planner {
  return {
    ...planner,
    recorrencias: [
      {
        id: "rec-igreja",
        versoes: [{ id: "2026-09-06", desde: "2026-09-06", faixa: "diario", inicio: 600, fim: 720, texto: "Igreja", regra: TODO_DOMINGO }],
      },
    ],
  };
}

/** Embaralha as chaves como o jsonb do Postgres faz. */
function comoVoltaDoServidor(planner: Planner): Planner {
  const embaralhar = (valor: unknown): unknown => {
    if (Array.isArray(valor)) return valor.map(embaralhar);
    if (valor && typeof valor === "object") {
      return Object.fromEntries(
        Object.entries(valor as Record<string, unknown>)
          .reverse()
          .map(([k, v]) => [k, embaralhar(v)]),
      );
    }
    return valor;
  };
  return embaralhar(JSON.parse(JSON.stringify(planner))) as Planner;
}

describe("campos novos entre aparelhos", () => {
  it("título do dia e avaliação da semana seguem o carimbo, e apagar o título também sincroniza", () => {
    const comum = base();
    const a = editar(comum, 2_000, (p) => atualizarDia(p, QUINTA, (d) => ({ ...d, titulo: "Batismo do Pedro" })));
    const b = editar(comum, 2_500, (p) => atualizarSemana(p, SEMANA, (s) => ({ ...s, avaliacao: "semana boa" })));

    let juntos = mesclarPlanners(a, b, 5_000);
    expect(pegarDia(juntos, QUINTA)?.titulo).toBe("Batismo do Pedro");
    expect(juntos.semanas[SEMANA]?.avaliacao).toBe("semana boa");

    const apagou = editar(juntos, 6_000, (p) => atualizarDia(p, QUINTA, (d) => ({ ...d, titulo: "" })));
    juntos = mesclarPlanners(juntos, apagou, 7_000);
    expect(pegarDia(juntos, QUINTA)?.titulo).toBe("");
    expect(pegarDia(mesclarPlanners(apagou, juntos, 7_000), QUINTA)?.titulo).toBe("");
  });

  it("um campo que esta versão não conhece passa intacto pela junção", () => {
    const futuro = { ...base(), algoDoFuturo: { x: 1 } } as Planner & { algoDoFuturo: unknown };
    const juntos = mesclarPlanners(base(), futuro, 5_000) as Planner & { algoDoFuturo?: unknown };
    expect(juntos.algoDoFuturo).toEqual({ x: 1 });
    expect(juntos.versaoEsquema).toBe(ESQUEMA_ATUAL);
  });

  it("o mesmo conteúdo com as chaves em outra ordem conta como igual (o jsonb reordena)", () => {
    const planner = editar(comIgreja(base()), 2_000, (p) => atualizarDia(p, QUINTA, (d) => ({ ...d, titulo: "x" })));
    expect(iguais(planner, comoVoltaDoServidor(planner))).toBe(true);
    expect(jsonCanonico({ b: 1, a: 2 })).toBe(jsonCanonico({ a: 2, b: 1 }));
  });

  it("empate de carimbo com textos diferentes termina igual nos dois aparelhos", () => {
    const comum = base();
    const a = editar(comum, 2_000, (p) => atualizarDia(p, QUINTA, (d) => ({ ...d, diario: "versão A" })));
    const b = editar(comum, 2_000, (p) => atualizarDia(p, QUINTA, (d) => ({ ...d, diario: "versão B" })));
    expect(pegarDia(mesclarPlanners(a, b, 5_000), QUINTA)?.diario).toBe(pegarDia(mesclarPlanners(b, a, 5_000), QUINTA)?.diario);
  });
});

describe("recorrências entre aparelhos", () => {
  it("mudar a série num aparelho e parar no outro somam", () => {
    const comum = editar(base(), 1_500, comIgreja);
    const computador = editar(comum, 2_000, (p) =>
      editarDesteDiaEmDiante(p, "rec-igreja", "2026-10-04", {
        faixa: "diario",
        inicio: 540,
        fim: 660,
        texto: "Igreja",
        regra: TODO_DOMINGO,
      }),
    );
    const celular = editar(comum, 3_000, (p) => pararDesteDiaEmDiante(p, "rec-igreja", "2026-12-27"));

    for (const juntos of [mesclarPlanners(computador, celular, 5_000), mesclarPlanners(celular, computador, 5_000)]) {
      const serie = juntos.recorrencias![0]!;
      expect(serie.versoes.map((v) => v.desde)).toEqual(["2026-09-06", "2026-10-04"]);
      expect(serie.ate).toBe("2026-12-26");
      expect(blocosDoDia(juntos, "2026-10-11")[0]).toMatchObject({ inicio: 540 });
      expect(proximasDatas(serie, "2026-12-01", 10)).toEqual(["2026-12-06", "2026-12-13", "2026-12-20"]);
    }
  });

  it("dois aparelhos editando a mesma ocorrência não duplicam o bloco", () => {
    const comum = editar(garantirSemana(base(), SEMANA), 1_500, comIgreja);
    const id = idDaOcorrencia("rec-igreja", DOM);
    const a = editar(comum, 2_000, (p) => marcarEstadoDoBloco(p, DOM, id, "feito"));
    const b = editar(comum, 2_100, (p) => marcarEstadoDoBloco(p, DOM, id, "adiado"));
    const juntos = mesclarPlanners(a, b, 5_000);
    expect(blocosDoDia(juntos, DOM)).toHaveLength(1);
    expect(blocosDoDia(juntos, DOM)[0]?.estado).toBe("adiado");
  });

  it("pular num aparelho vence uma edição mais velha do outro; desfazer o pulo também sincroniza", () => {
    const comum = editar(garantirSemana(base(), SEMANA), 1_500, comIgreja);
    const id = idDaOcorrencia("rec-igreja", DOM);
    const editou = editar(comum, 2_000, (p) =>
      atualizarDiaEfetivo(p, DOM, (d) => ({ ...d, blocos: d.blocos.map((b) => (b.id === id ? { ...b, texto: "Igreja + ceia" } : b)) })),
    );
    const pulou = editar(comum, 3_000, (p) => atualizarDiaEfetivo(p, DOM, (d) => apagarBloco(d, id)));

    let juntos = mesclarPlanners(editou, pulou, 5_000);
    expect(blocosDoDia(juntos, DOM)).toEqual([]);

    const voltou = editar(juntos, 6_000, (p) => voltarAoPadrao(p, "rec-igreja", DOM));
    juntos = mesclarPlanners(juntos, voltou, 7_000);
    expect(blocosDoDia(juntos, DOM).map((b) => b.texto)).toEqual(["Igreja"]);
  });

  it("a lápide de uma ocorrência não expira", () => {
    const comum = editar(garantirSemana(base(), SEMANA), 1_500, comIgreja);
    const id = idDaOcorrencia("rec-igreja", DOM);
    const marcou = editar(comum, 2_000, (p) => marcarEstadoDoBloco(p, DOM, id, "feito"));
    const desmarcou = editar(marcou, 3_000, (p) => marcarEstadoDoBloco(p, DOM, id, null));
    const muitoDepois = 3_000 + 90 * 24 * 60 * 60 * 1000;
    const juntos = mesclarPlanners(desmarcou, desmarcou, muitoDepois);
    expect(pegarDia(juntos, DOM)?.removidos?.[id]).toBe(3_000);
    expect(blocosDoDia(mesclarPlanners(juntos, marcou, muitoDepois), DOM)[0]?.estado).toBeUndefined();
  });
});

describe("desfazer sem apagar o que veio de outro aparelho", () => {
  it("o bloco criado no celular sobrevive a um Ctrl+Z no computador", () => {
    const comum = base();
    // Computador: digita no diário (um passo do histórico).
    const antesDoPasso = comum;
    const depoisDoPasso = editar(comum, 2_000, (p) => atualizarDia(p, "2026-09-14", (d) => ({ ...d, diario: "segunda" })));
    // Celular: cria o dentista e sincroniza; o computador recebe.
    const celular = editar(comum, 2_500, (p) => comBloco(p, QUINTA, "dentista"));
    const computador = mesclarPlanners(depoisDoPasso, celular, 3_000);

    // Ctrl+Z no computador.
    const desfeito = carimbarMudancas(computador, reverter(computador, depoisDoPasso, antesDoPasso), 4_000);
    expect(pegarDia(desfeito, "2026-09-14")?.diario).toBe("");
    expect(pegarDia(desfeito, QUINTA)?.blocos.map((b) => b.texto)).toEqual(["dentista"]);

    // E a próxima junção com o celular não traz o texto desfeito de volta, nem apaga o dentista.
    const depois = mesclarPlanners(desfeito, celular, 5_000);
    expect(pegarDia(depois, "2026-09-14")?.diario).toBe("");
    expect(pegarDia(depois, QUINTA)?.blocos.map((b) => b.texto)).toEqual(["dentista"]);
  });

  it("desfazer uma exclusão que já foi para o servidor traz o bloco de volta em todos", () => {
    const comum = editar(base(), 1_500, (p) => comBloco(p, QUINTA, "lanchar"));
    const id = pegarDia(comum, QUINTA)!.blocos[0]!.id;
    const apagou = editar(comum, 2_000, (p) => atualizarDia(p, QUINTA, (d) => apagarBloco(d, id)));
    const servidor = apagou;

    const desfeito = carimbarMudancas(apagou, reverter(apagou, apagou, comum), 3_000);
    expect(pegarDia(desfeito, QUINTA)?.blocos.map((b) => b.texto)).toEqual(["lanchar"]);
    expect(pegarDia(mesclarPlanners(desfeito, servidor, 4_000), QUINTA)?.blocos.map((b) => b.texto)).toEqual(["lanchar"]);
    expect(pegarDia(mesclarPlanners(servidor, desfeito, 4_000), QUINTA)?.blocos.map((b) => b.texto)).toEqual(["lanchar"]);
  });

  it("desfazer e refazer voltam exatamente, mesmo com carimbos novos no meio", () => {
    const antes = base();
    const depois = editar(antes, 2_000, (p) => comBloco(p, QUINTA, "inglês"));
    const desfeito = carimbarMudancas(depois, reverter(depois, depois, antes), 3_000);
    expect(pegarDia(desfeito, QUINTA)?.blocos).toEqual([]);
    const refeito = carimbarMudancas(desfeito, reverter(desfeito, antes, depois), 4_000);
    expect(pegarDia(refeito, QUINTA)?.blocos.map((b) => b.texto)).toEqual(["inglês"]);
    // O bloco refeito vence a lápide do desfazer.
    expect(pegarDia(mesclarPlanners(desfeito, refeito, 5_000), QUINTA)?.blocos).toHaveLength(1);
  });
});

describe("o que a revisão adversarial encontrou", () => {
  it("desfazer a criação de uma série não a ressuscita na rodada seguinte", () => {
    const comum = base();
    const criou = editar(comum, 2_000, comIgreja);
    const servidor = criou; // já foi para o servidor

    // Ctrl+Z: reverter tira a série da lista; o carimbo transforma isso em "apagada".
    const desfeito = carimbarMudancas(criou, reverter(criou, criou, comum), 3_000);
    expect(desfeito.recorrencias?.[0]).toMatchObject({ id: "rec-igreja", apagada: true });
    expect(blocosDoDia(desfeito, DOM)).toEqual([]);

    for (const juntos of [mesclarPlanners(desfeito, servidor, 4_000), mesclarPlanners(servidor, desfeito, 4_000)]) {
      expect(blocosDoDia(juntos, DOM)).toEqual([]);
    }
  });

  it("listas na mesma ordem ou em ordens diferentes contam como iguais (senão os dois regravam para sempre)", () => {
    const comum = editar(base(), 1_000, (p) => comBloco(p, QUINTA, "inglês"));
    const a = editar(comum, 2_000, (p) => comBloco(p, QUINTA, "dentista", 600, 660));
    const b = editar(comum, 2_100, (p) => comBloco(p, QUINTA, "mercado", 700, 760));

    const noA = mesclarPlanners(a, b, 5_000);
    const noB = mesclarPlanners(b, a, 5_000);
    const textosDe = (p: Planner) => (pegarDia(p, QUINTA)?.blocos ?? []).map((x) => x.texto).sort();

    expect(textosDe(noA)).toEqual(textosDe(noB));
    // As ordens continuam diferentes — e mesmo assim ninguém precisa regravar.
    expect(iguais(noA, noB)).toBe(true);
    expect(iguais(mesclarPlanners(noA, noB, 6_000), noB)).toBe(true);
  });

  it("a pendência herdada é a mesma nos dois aparelhos, mesmo que um pule uma semana", () => {
    let planner = garantirSemana(criarPlanner(), "2026-08-31");
    planner = atualizarSemana(planner, "2026-08-31", (s) => ({
      ...s,
      adiados: [{ id: "adi-1", texto: "pagar o IPTU", prazo: null, resolvido: false }],
    }));

    // O computador abre a semana do meio antes de chegar na de 14/09.
    const computador = garantirSemana(garantirSemana(planner, "2026-09-07"), SEMANA);
    // O celular vai direto.
    const celular = garantirSemana(planner, SEMANA);

    const idsNoComputador = computador.semanas[SEMANA]!.adiados.map((a) => a.id);
    expect(idsNoComputador).toEqual(celular.semanas[SEMANA]!.adiados.map((a) => a.id));

    const juntos = mesclarPlanners(carimbarMudancas(planner, computador, 2_000), carimbarMudancas(planner, celular, 2_100), 5_000);
    expect(juntos.semanas[SEMANA]?.adiados.map((a) => a.texto)).toEqual(["pagar o IPTU"]);
  });
});
