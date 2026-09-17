import { describe, expect, it } from "vitest";

import {
  apagarBloco,
  blocosDaFaixa,
  espacoLivre,
  inserirBloco,
  moverBloco,
  redimensionarBloco,
  sincronizarLinhaDoDiario,
} from "./blocos";
import {
  diaDaSemanaISO,
  diaEmCurso,
  diasDaSemana,
  intervaloCurtoDaSemana,
  lerDataBR,
  mesDaSemana,
  semanaIdDe,
  semanasDoMes,
  slugDoDia,
  somarSemanas,
} from "./datas";
import {
  FAIXAS_DA_PLANILHA_ORIGINAL,
  FAIXAS_HORA,
  FAIXAS_MEIA_HORA,
  FAIXAS_PLANILHA,
  encaixarIntervalo,
  quantidadeDeFaixas,
  rotuloDeMinutos,
} from "./horarios";
import { contarSemana, indicadoresDaSemana } from "./indicadores";
import { adicionarCompromisso, definirEstadoDoCompromisso, definirTextoDoCompromisso } from "./metas";
import {
  aplicarRotina,
  atualizarDia,
  atualizarSemana,
  copiarDia,
  criarPlanner,
  criarSemana,
  garantirSemana,
  limparDia,
  marcarEstadoDoBloco,
  pegarDia,
  salvarDiaComoRotina,
} from "./planner";
import { definirCampoDaLinha, linhasDeTarefas } from "./tarefas";
import type { Dia, Planner } from "./tipos";

const QUINTA = "2020-05-07";
const SEMANA = "2020-05-04";

function plannerComDia(): Planner {
  return garantirSemana(criarPlanner(), SEMANA);
}

function diaDe(planner: Planner, data = QUINTA): Dia {
  const dia = pegarDia(planner, data);
  if (!dia) throw new Error("dia não existe");
  return dia;
}

describe("régua de horários", () => {
  it("tem as 30 faixas da planilha, de 7h às 00h", () => {
    expect(FAIXAS_DA_PLANILHA_ORIGINAL).toHaveLength(30);
    expect(FAIXAS_DA_PLANILHA_ORIGINAL[0]).toMatchObject({ inicio: 420, fim: 480, rotulo: "7h" });
    expect(FAIXAS_DA_PLANILHA_ORIGINAL[2]).toMatchObject({ inicio: 540, rotulo: "9h" });
    expect(FAIXAS_DA_PLANILHA_ORIGINAL[3]).toMatchObject({ inicio: 570, rotulo: "09:30" });
    expect(FAIXAS_DA_PLANILHA_ORIGINAL[26]).toMatchObject({ inicio: 21 * 60, rotulo: "21h" });
    expect(FAIXAS_DA_PLANILHA_ORIGINAL[29]).toMatchObject({ inicio: 1440, fim: 1500, rotulo: "00h" });
  });

  it("no app, cobre as 24 horas do dia do planner: das 04h às 04h", () => {
    expect(FAIXAS_PLANILHA).toHaveLength(36);
    expect(FAIXAS_PLANILHA.map((f) => f.rotulo).slice(0, 4)).toEqual(["4h", "5h", "6h", "7h"]);
    expect(FAIXAS_PLANILHA.map((f) => f.rotulo).slice(-4)).toEqual(["00h", "1h", "2h", "3h"]);
    expect(FAIXAS_PLANILHA[FAIXAS_PLANILHA.length - 1]?.fim).toBe(28 * 60);
    expect(FAIXAS_PLANILHA.slice(3, 33)).toEqual(FAIXAS_DA_PLANILHA_ORIGINAL);
    expect(FAIXAS_MEIA_HORA).toHaveLength(48);
    expect(FAIXAS_HORA).toHaveLength(24);
    expect(FAIXAS_HORA[0]?.inicio).toBe(240);
  });

  it("o dia em curso só vira às 04h", () => {
    expect(diaEmCurso(new Date(2026, 8, 20, 1, 30))).toBe("2026-09-19");
    expect(diaEmCurso(new Date(2026, 8, 20, 3, 59))).toBe("2026-09-19");
    expect(diaEmCurso(new Date(2026, 8, 20, 4, 0))).toBe("2026-09-20");
    // segunda à 01h ainda é o domingo — e a semana anterior
    expect(semanaIdDe(diaEmCurso(new Date(2026, 8, 21, 1, 0)))).toBe("2026-09-14");
  });

  it("é de meia em meia hora só entre 9h e 21h", () => {
    const meiasHoras = FAIXAS_DA_PLANILHA_ORIGINAL.filter((f) => f.fim - f.inicio === 30);
    expect(meiasHoras).toHaveLength(24);
    expect(meiasHoras[0]?.inicio).toBe(540);
    expect(meiasHoras[meiasHoras.length - 1]?.fim).toBe(21 * 60);
  });

  it("escreve a hora como a planilha escrevia", () => {
    expect(rotuloDeMinutos(420)).toBe("7h");
    expect(rotuloDeMinutos(570)).toBe("09:30");
    expect(rotuloDeMinutos(1440)).toBe("00h");
  });

  it("encaixa qualquer intervalo nas bordas, sempre com ao menos uma faixa", () => {
    const encaixado = encaixarIntervalo(FAIXAS_PLANILHA, 9 * 60 + 10, 9 * 60 + 12);
    expect(encaixado).toMatchObject({ inicio: 540, fim: 570 });
    expect(quantidadeDeFaixas(FAIXAS_PLANILHA, 540, 570)).toBe(1);
    expect(quantidadeDeFaixas(FAIXAS_PLANILHA, 570, 12 * 60 + 30)).toBe(6);
  });
});

describe("datas", () => {
  it("a semana começa na segunda e tem sete dias", () => {
    expect(semanaIdDe(QUINTA)).toBe(SEMANA);
    expect(diaDaSemanaISO(QUINTA)).toBe(4);
    expect(slugDoDia(QUINTA)).toBe("quinta");
    expect(diasDaSemana(SEMANA)).toEqual([
      "2020-05-04",
      "2020-05-05",
      "2020-05-06",
      "2020-05-07",
      "2020-05-08",
      "2020-05-09",
      "2020-05-10",
    ]);
  });

  it("o mês da semana é o da quinta-feira, então a virada do mês não conta duas vezes", () => {
    // 27/04/2020 a 03/05/2020: a quinta é 30/04 — a semana é de abril.
    expect(mesDaSemana("2020-04-27")).toBe("2020-04");
    expect(mesDaSemana(SEMANA)).toBe("2020-05");
    expect(semanasDoMes("2020-05")).toEqual([
      "2020-05-04",
      "2020-05-11",
      "2020-05-18",
      "2020-05-25",
    ]);
    expect(semanasDoMes("2020-05").map(mesDaSemana).every((m) => m === "2020-05")).toBe(true);
  });

  it("soma semanas e formata o intervalo curto do cabeçalho", () => {
    expect(somarSemanas(SEMANA, 1)).toBe("2020-05-11");
    expect(somarSemanas(SEMANA, -1)).toBe("2020-04-27");
    expect(intervaloCurtoDaSemana(SEMANA)).toBe("04/05 – 10/05");
  });

  it("lê a data escrita à mão na planilha", () => {
    expect(lerDataBR("Dia: 07/05/2020".replace("Dia: ", ""))).toBe("2020-05-07");
    expect(lerDataBR("7/5/20")).toBe("2020-05-07");
    expect(lerDataBR("sem data")).toBeNull();
  });
});

describe("blocos", () => {
  it("cria um bloco que ocupa várias faixas, como mesclar células", () => {
    const planner = atualizarDia(plannerComDia(), QUINTA, (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 15 * 60, fim: 17 * 60, texto: "aulas de inglês" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });

    const bloco = blocosDaFaixa(diaDe(planner), "diario")[0];
    expect(bloco).toMatchObject({ inicio: 900, fim: 1020, texto: "aulas de inglês" });
    expect(quantidadeDeFaixas(FAIXAS_PLANILHA, bloco!.inicio, bloco!.fim)).toBe(4);
  });

  it("não deixa dois blocos se sobreporem na mesma coluna", () => {
    const base = atualizarDia(plannerComDia(), QUINTA, (dia) => {
      const primeiro = inserirBloco(
        dia,
        { faixa: "diario", inicio: 15 * 60, fim: 17 * 60, texto: "inglês" },
        FAIXAS_PLANILHA,
      );
      return primeiro?.dia ?? dia;
    });

    // Tentar começar dentro do bloco existente não cria nada.
    const dentro = inserirBloco(
      diaDe(base),
      { faixa: "diario", inicio: 16 * 60, fim: 18 * 60, texto: "outro" },
      FAIXAS_PLANILHA,
    );
    expect(dentro).toBeNull();

    // Começar antes e passar por cima apara no vizinho.
    const antes = inserirBloco(
      diaDe(base),
      { faixa: "diario", inicio: 14 * 60, fim: 18 * 60, texto: "almoço longo" },
      FAIXAS_PLANILHA,
    );
    expect(antes?.bloco).toMatchObject({ inicio: 840, fim: 900 });

    // A mesma faixa de horário na outra coluna é livre: é o plano alternativo.
    const alternativo = inserirBloco(
      diaDe(base),
      { faixa: "alternativo", inicio: 15 * 60, fim: 17 * 60, texto: "estudar em casa" },
      FAIXAS_PLANILHA,
    );
    expect(alternativo?.bloco.faixa).toBe("alternativo");
  });

  it("mover e redimensionar respeitam vizinhos e as bordas da grade", () => {
    let dia = diaDe(plannerComDia());
    dia = inserirBloco(dia, { faixa: "diario", inicio: 420, fim: 480, texto: "acordar" }, FAIXAS_PLANILHA)!.dia;
    dia = inserirBloco(dia, { faixa: "diario", inicio: 540, fim: 600, texto: "estudo" }, FAIXAS_PLANILHA)!.dia;
    const estudo = blocosDaFaixa(dia, "diario")[1]!;

    // Esticar para cima esbarra no bloco das 7h (que termina às 8h).
    const esticado = redimensionarBloco(dia, estudo.id, { inicio: 420 }, FAIXAS_PLANILHA);
    expect(blocosDaFaixa(esticado, "diario")[1]).toMatchObject({ inicio: 480 });

    // A última faixa é a das 00h: não dá para ir além dela.
    const noFim = moverBloco(dia, estudo.id, { inicio: 1440 }, FAIXAS_PLANILHA);
    const movido = blocosDaFaixa(noFim, "diario").find((b) => b.id === estudo.id);
    expect(movido).toMatchObject({ inicio: 1440, fim: 1500 });

    expect(espacoLivre(dia, "diario", 420, 480)).toBeNull();
    expect(apagarBloco(dia, estudo.id).blocos).toHaveLength(1);
  });

  it("mover para a outra coluna é permitido", () => {
    let dia = diaDe(plannerComDia());
    dia = inserirBloco(dia, { faixa: "diario", inicio: 540, fim: 600, texto: "x" }, FAIXAS_PLANILHA)!.dia;
    const bloco = dia.blocos[0]!;
    const depois = moverBloco(dia, bloco.id, { faixa: "alternativo", inicio: 540 }, FAIXAS_PLANILHA);
    expect(depois.blocos[0]?.faixa).toBe("alternativo");
  });
});

describe("não fiz vira linha no diário", () => {
  it("escreve, reescreve e apaga a linha do bloco sem tocar no resto", () => {
    const comTexto = sincronizarLinhaDoDiario("casas pedro fechada", "lavar a louça", "saiu do meu horário");
    expect(comTexto).toBe("casas pedro fechada\nlavar a louça — não fiz: saiu do meu horário");

    const reescrito = sincronizarLinhaDoDiario(comTexto, "lavar a louça", "esqueci");
    expect(reescrito).toBe("casas pedro fechada\nlavar a louça — não fiz: esqueci");
    expect(reescrito.split("\n")).toHaveLength(2);

    const apagado = sincronizarLinhaDoDiario(reescrito, "lavar a louça", null);
    expect(apagado).toBe("casas pedro fechada");
  });

  it("marcar o bloco como não feito escreve no diário do dia", () => {
    let planner = atualizarDia(plannerComDia(), QUINTA, (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 14 * 60 + 30, fim: 15 * 60, texto: "lavar a louça" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    const bloco = diaDe(planner).blocos[0]!;

    planner = marcarEstadoDoBloco(planner, QUINTA, bloco.id, "nao-feito", "saiu do meu horário");
    expect(diaDe(planner).diario).toContain("lavar a louça — não fiz: saiu do meu horário");
    expect(diaDe(planner).blocos[0]?.estado).toBe("nao-feito");

    planner = marcarEstadoDoBloco(planner, QUINTA, bloco.id, "feito");
    expect(diaDe(planner).diario).not.toContain("não fiz");
  });

  it("adiar um bloco abre uma linha em Compromissos Adiados", () => {
    let planner = atualizarDia(plannerComDia(), QUINTA, (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 20 * 60, fim: 20 * 60 + 30, texto: "resumo do livro" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    const bloco = diaDe(planner).blocos[0]!;

    planner = marcarEstadoDoBloco(planner, QUINTA, bloco.id, "adiado");
    expect(planner.semanas[SEMANA]?.adiados).toHaveLength(1);
    expect(planner.semanas[SEMANA]?.adiados[0]).toMatchObject({ texto: "resumo do livro" });

    planner = marcarEstadoDoBloco(planner, QUINTA, bloco.id, null);
    expect(planner.semanas[SEMANA]?.adiados).toHaveLength(0);
  });
});

describe("semana, rotina e herança", () => {
  it("a semana nova nasce com a rotina do dia da semana aplicada", () => {
    let planner = plannerComDia();
    planner = atualizarDia(planner, "2020-05-04", (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 9 * 60, fim: 18 * 60, texto: "TRABALHO" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    planner = salvarDiaComoRotina(planner, "2020-05-04");
    expect(planner.rotina[1]).toHaveLength(1);

    const proxima = garantirSemana(planner, "2020-05-11");
    const segunda = pegarDia(proxima, "2020-05-11");
    expect(segunda?.blocos[0]).toMatchObject({ texto: "TRABALHO", inicio: 540, fim: 1080 });
  });

  it("aplicar rotina num dia que já tem blocos só preenche o que está livre", () => {
    let planner = plannerComDia();
    planner = atualizarDia(planner, "2020-05-04", (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 9 * 60, fim: 18 * 60, texto: "TRABALHO" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    planner = salvarDiaComoRotina(planner, "2020-05-04");

    // A semana nova já nasce com a rotina; aqui o caso é outro: um dia limpo,
    // com um compromisso marcado, recebendo a rotina depois.
    planner = garantirSemana(planner, "2020-05-11");
    planner = limparDia(planner, "2020-05-11");
    planner = atualizarDia(planner, "2020-05-11", (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 10 * 60, fim: 11 * 60, texto: "médico" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    planner = aplicarRotina(planner, "2020-05-11");

    const blocos = blocosDaFaixa(pegarDia(planner, "2020-05-11")!, "diario");
    expect(blocos.map((b) => b.texto)).toContain("médico");
    // O TRABALHO entra só no espaço livre antes da consulta.
    expect(blocos.find((b) => b.texto === "TRABALHO")).toMatchObject({ inicio: 540, fim: 600 });
  });

  it("copiar um dia leva os blocos e mantém o diário do destino", () => {
    let planner = plannerComDia();
    planner = atualizarDia(planner, QUINTA, (dia) => {
      const criado = inserirBloco(
        dia,
        { faixa: "diario", inicio: 8 * 60, fim: 9 * 60, texto: "acordar" },
        FAIXAS_PLANILHA,
      );
      return criado?.dia ?? dia;
    });
    planner = atualizarDia(planner, "2020-05-08", (dia) => ({ ...dia, diario: "anotação da sexta" }));
    planner = copiarDia(planner, QUINTA, "2020-05-08");

    expect(pegarDia(planner, "2020-05-08")?.blocos[0]?.texto).toBe("acordar");
    expect(pegarDia(planner, "2020-05-08")?.diario).toBe("anotação da sexta");
  });

  it("adiados não resolvidos passam para a semana seguinte marcados como herdados", () => {
    let planner = plannerComDia();
    planner = atualizarSemana(planner, SEMANA, (semana) => ({
      ...semana,
      adiados: [
        { id: "a1", texto: "consertar a cortina", prazo: "2020-05-09", resolvido: false },
        { id: "a2", texto: "já resolvido", prazo: null, resolvido: true },
      ],
    }));

    const proxima = garantirSemana(planner, "2020-05-11");
    const herdados = proxima.semanas["2020-05-11"]?.adiados ?? [];
    expect(herdados).toHaveLength(1);
    expect(herdados[0]).toMatchObject({ texto: "consertar a cortina", herdadoDe: SEMANA });
    // Herdar não mexe na semana de origem.
    expect(proxima.semanas[SEMANA]?.adiados).toHaveLength(2);
  });
});

describe("indicadores", () => {
  it("conta realizados e adiados da semana e soma o mês pela regra da quinta", () => {
    let planner = plannerComDia();
    planner = atualizarSemana(planner, SEMANA, (semana) => {
      let atual = adicionarCompromisso(semana, "ler 30 páginas");
      atual = adicionarCompromisso(atual, "estudar inglês");
      atual = adicionarCompromisso(atual, "organizar o guarda-roupa");
      const [primeiro, segundo, terceiro] = atual.compromissos;
      atual = definirEstadoDoCompromisso(atual, primeiro!.id, "realizado");
      atual = definirEstadoDoCompromisso(atual, segundo!.id, "realizado");
      atual = definirEstadoDoCompromisso(atual, terceiro!.id, "adiado");
      return atual;
    });

    expect(contarSemana(planner.semanas[SEMANA])).toEqual({ realizados: 2, adiados: 1 });

    planner = garantirSemana(planner, "2020-05-11");
    planner = atualizarSemana(planner, "2020-05-11", (semana) => {
      const atual = adicionarCompromisso(semana, "caminhar 3x");
      return definirEstadoDoCompromisso(atual, atual.compromissos[0]!.id, "realizado");
    });

    const indicadores = indicadoresDaSemana(planner, "2020-05-11");
    expect(indicadores.semana.realizados).toBe(1);
    expect(indicadores.mes.realizados).toBe(3);
    expect(indicadores.serie).toHaveLength(4);
    expect(indicadores.serie.find((p) => p.atual)?.semana).toBe("2020-05-11");
  });
});

describe("lista de tarefas espelhada", () => {
  it("espelha os compromissos escritos, sem nunca mostrar zero", () => {
    let semana = criarSemana(SEMANA);
    semana = adicionarCompromisso(semana, "entregar os quadros");
    semana = adicionarCompromisso(semana, ""); // linha em branco não vira tarefa
    const linhas = linhasDeTarefas(semana);

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ oQue: "entregar os quadros", espelhada: true });
    expect(linhas.some((l) => l.oQue === "0")).toBe(false);
  });

  it("o que se escreve nas outras colunas fica preso ao compromisso", () => {
    let semana = adicionarCompromisso(criarSemana(SEMANA), "aulas de inglês");
    const compromisso = semana.compromissos[0]!;
    semana = definirCampoDaLinha(semana, `compromisso:${compromisso.id}`, "quando", "ter e qui");
    semana = definirTextoDoCompromisso(semana, compromisso.id, "aulas de inglês (online)");

    const linha = linhasDeTarefas(semana)[0];
    expect(linha).toMatchObject({ oQue: "aulas de inglês (online)", quando: "ter e qui" });
  });
});
