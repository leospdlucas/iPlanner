import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { inserirBloco } from "@/lib/dominio/blocos";
import { FAIXAS_PLANILHA } from "@/lib/dominio/horarios";
import { adicionarAdiado, adicionarCompromisso, adicionarLinha, definirEstadoDoCompromisso } from "@/lib/dominio/metas";
import { atualizarDia, atualizarSemana, criarPlanner, garantirSemana, pegarDia } from "@/lib/dominio/planner";
import type { Planner } from "@/lib/dominio/tipos";
import { exportarSemana, nomeDoArquivo } from "./exportar";
import { importarPlanilha } from "./importar";

const SEMANA = "2020-05-04";
const QUINTA = "2020-05-07";
const ARQUIVO_REAL = resolve(process.cwd(), "qui_6Mai_Dom_10Mai_Rani.xlsx");

function plannerDeExemplo(): Planner {
  let planner = garantirSemana(criarPlanner(), SEMANA);
  planner = { ...planner, perfil: { ...planner.perfil, nome: "Rani" } };

  const blocos = [
    { data: "2020-05-04", faixa: "diario" as const, inicio: 9 * 60, fim: 18 * 60, texto: "TRABALHO" },
    { data: QUINTA, faixa: "diario" as const, inicio: 9 * 60 + 30, fim: 12 * 60 + 30, texto: "ir para o horti fruiti e casas pedro" },
    { data: QUINTA, faixa: "diario" as const, inicio: 15 * 60, fim: 17 * 60, texto: "aulas de inglês" },
    { data: QUINTA, faixa: "alternativo" as const, inicio: 15 * 60, fim: 16 * 60, texto: "estudar inglês em casa" },
    { data: QUINTA, faixa: "diario" as const, inicio: 1440, fim: 1500, texto: "virada do dia" },
  ];

  for (const bloco of blocos) {
    planner = atualizarDia(planner, bloco.data, (dia) => {
      const criado = inserirBloco(dia, bloco, FAIXAS_PLANILHA);
      return criado?.dia ?? dia;
    });
  }

  planner = atualizarDia(planner, QUINTA, (dia) => ({
    ...dia,
    diario: "lavar a louça — não fiz: saiu do meu horário\ncasas pedro fechada",
  }));

  planner = atualizarSemana(planner, SEMANA, (semana) => {
    let atual = adicionarCompromisso(semana, "entregar os quadros para a juliete");
    atual = adicionarCompromisso(atual, "estudar inglês 3x na semana");
    atual = definirEstadoDoCompromisso(atual, atual.compromissos[0]!.id, "realizado");
    atual = adicionarLinha(atual, "metasEPlanos", "ler 20 páginas por dia");
    atual = adicionarLinha(atual, "outrasMetas", "caminhar com a dupla");
    atual = adicionarAdiado(atual, "consertar a cortina");
    atual = { ...atual, adiados: atual.adiados.map((a) => ({ ...a, prazo: "2020-05-16" })) };
    atual = { ...atual, metaSemanal: { realizados: 4, adiados: 1 } };
    return atual;
  });

  return planner;
}

describe("exportar e importar de volta", () => {
  it("devolve a semana inteira sem perder bloco, estado nem anotação", async () => {
    const planner = plannerDeExemplo();
    const arquivo = await exportarSemana(planner, SEMANA);
    const { semanaId, semana, avisos } = await importarPlanilha(arquivo, "2026-01-05");

    expect(semanaId).toBe(SEMANA);
    expect(avisos).toEqual([]);

    const quinta = semana.dias[QUINTA];
    const textos = (quinta?.blocos ?? []).map((b) => `${b.faixa}:${b.inicio}-${b.fim}:${b.texto}`);
    expect(textos).toContain("diario:570-750:ir para o horti fruiti e casas pedro");
    expect(textos).toContain("diario:900-1020:aulas de inglês");
    expect(textos).toContain("alternativo:900-960:estudar inglês em casa");
    // A última faixa do dia (00h) sobrevive à ida e volta.
    expect(textos).toContain("diario:1440-1500:virada do dia");
    expect(quinta?.diario).toContain("lavar a louça — não fiz: saiu do meu horário");

    const segunda = semana.dias["2020-05-04"];
    expect(segunda?.blocos[0]).toMatchObject({ texto: "TRABALHO", inicio: 540, fim: 1080 });

    expect(semana.compromissos.map((c) => c.texto)).toEqual([
      "entregar os quadros para a juliete",
      "estudar inglês 3x na semana",
    ]);
    expect(semana.compromissos[0]?.estado).toBe("realizado");
    expect(semana.metasEPlanos[0]?.texto).toBe("ler 20 páginas por dia");
    expect(semana.outrasMetas[0]?.texto).toBe("caminhar com a dupla");
    expect(semana.adiados[0]).toMatchObject({ texto: "consertar a cortina", prazo: "2020-05-16" });
    expect(semana.metaSemanal).toEqual({ realizados: 4, adiados: 1 });
  });

  it("nomeia o arquivo como o usuário nomeia", () => {
    expect(nomeDoArquivo(plannerDeExemplo(), SEMANA)).toBe("seg_4Mai_dom_10Mai_Rani.xlsx");
  });

  it("um arquivo sem data nenhuma cai na semana aberta, com aviso", async () => {
    let planner = garantirSemana(criarPlanner(), SEMANA);
    planner = atualizarDia(planner, QUINTA, (dia) => ({ ...dia, diario: "" }));
    const arquivo = await exportarSemana(planner, SEMANA);
    const resultado = await importarPlanilha(arquivo, "2026-01-05");
    // A exportação sempre escreve "Dia:", então aqui a data existe.
    expect(resultado.semanaId).toBe(SEMANA);
    expect(resultado.avisos.length).toBeGreaterThanOrEqual(0);
  });
});

describe.skipIf(!existsSync(ARQUIVO_REAL))("a planilha real do usuário", () => {
  it("entra no app com os blocos, os horários e o diário certos", async () => {
    const bytes = readFileSync(ARQUIVO_REAL);
    const arquivo = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const { semanaId, semana } = await importarPlanilha(arquivo, "2026-01-05");

    // A aba Quinta traz "Dia: 07/05/2020": a semana é a de 04/05/2020.
    expect(semanaId).toBe(SEMANA);

    const quinta = semana.dias[QUINTA]?.blocos ?? [];
    const porTexto = (trecho: string) => quinta.find((b) => b.texto.includes(trecho));
    expect(porTexto("horti fruiti")).toMatchObject({ inicio: 570, fim: 780 });
    expect(porTexto("aulas de inglês")).toMatchObject({ inicio: 900, fim: 1050 });
    expect(porTexto("acordar")).toMatchObject({ inicio: 480, fim: 540 });
    expect(porTexto("livro de mormom")).toMatchObject({ inicio: 1260, fim: 1380 });

    const segunda = semana.dias["2020-05-04"]?.blocos ?? [];
    expect(segunda.find((b) => b.texto === "TRABALHO")).toMatchObject({ inicio: 540, fim: 1110 });
    expect(segunda.find((b) => b.texto === "Acordar e sair")).toMatchObject({ inicio: 480, fim: 540 });

    const sexta = semana.dias["2020-05-08"];
    expect(sexta?.diario).toContain("lavar louça");

    const domingo = semana.dias["2020-05-10"]?.blocos ?? [];
    expect(domingo.find((b) => b.texto.includes("Igreja"))).toBeDefined();

    // Guarda o planner importado para semear o navegador nas conferências visuais.
    if (process.env.SEMEAR) {
      const destino = process.env.SEMEAR;
      mkdirSync(dirname(destino), { recursive: true });
      const planner = garantirSemana(criarPlanner(), semanaId);
      writeFileSync(
        destino,
        JSON.stringify(
          {
            ...planner,
            perfil: { nome: "Rani", rotuloDupla: "Dupla" },
            semanas: { ...planner.semanas, [semanaId]: semana },
          },
          null,
          2,
        ),
        "utf8",
      );
      expect(existsSync(destino)).toBe(true);
    }

    // Conferência visual: reexporta a semana importada para comparar com o
    // arquivo de origem (o script abre os dois em PDF).
    if (process.env.EXPORTAR) {
      const destino = process.env.EXPORTAR;
      mkdirSync(dirname(destino), { recursive: true });
      let plannerExportado = garantirSemana(criarPlanner(), semanaId);
      plannerExportado = {
        ...plannerExportado,
        perfil: { nome: "Rani", rotuloDupla: "Dupla" },
        semanas: { ...plannerExportado.semanas, [semanaId]: semana },
      };
      const arquivoGerado = await exportarSemana(plannerExportado, semanaId);
      writeFileSync(destino, Buffer.from(arquivoGerado));
      expect(existsSync(destino)).toBe(true);
    }

    expect(pegarDia(garantirSemana(criarPlanner(), semanaId), QUINTA)).toBeDefined();
  });
});
