"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAplicar, usePlanner } from "@/ganchos/planner";
import { mesDaSemana } from "@/lib/dominio/datas";
import { definirAjustes, definirPerfil, garantirSemana } from "@/lib/dominio/planner";
import type { Planner, PresetHorarios, SemanaId, Tema } from "@/lib/dominio/tipos";
import { usePlannerStore } from "@/lib/estado/planner-store";
import { chaveEhValida, formatarChave, gerarChave } from "@/lib/sincronia/chave";
import { executarSincronizacao } from "@/lib/sincronia/executar";
import { VERSAO } from "@/lib/versao";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  semanaId: SemanaId;
}

function baixar(conteudo: Blob, nome: string): void {
  const url = URL.createObjectURL(conteudo);
  const elo = document.createElement("a");
  elo.href = url;
  elo.download = nome;
  document.body.append(elo);
  elo.click();
  elo.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DialogoDeAjustes({ aberto, aoFechar, semanaId }: Props) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const substituir = usePlannerStore((estado) => estado.substituir);
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const entradaPlanilha = useRef<HTMLInputElement>(null);
  const entradaBackup = useRef<HTMLInputElement>(null);
  const [recado, definirRecado] = useState<string | null>(null);
  const [chaveDigitada, definirChaveDigitada] = useState("");
  const sincronia = usePlannerStore((estado) => estado.sincronia);
  const definirChaveDeSincronia = usePlannerStore((estado) => estado.definirChaveDeSincronia);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) dialogo.showModal();
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);

  useEffect(() => {
    if (!recado) return;
    const timer = setTimeout(() => definirRecado(null), 4000);
    return () => clearTimeout(timer);
  }, [recado]);

  const escala = planner.ajustes.escala ?? 1;
  const definirEscala = (valor: number) =>
    aplicar((p) => definirAjustes(p, { escala: Math.round(valor * 100) / 100 }));
  const mudarEscala = (passo: number) =>
    definirEscala(Math.min(1.8, Math.max(0.8, escala + passo)));

  const descricaoDaSincronia = (() => {
    if (!sincronia.chave) return "desligado neste aparelho";
    switch (sincronia.estado) {
      case "sincronizando":
        return "sincronizando…";
      case "sem-rede":
        return "sem rede — vai sozinho quando voltar";
      case "erro":
        return `última tentativa falhou: ${sincronia.detalhe ?? "erro"}`;
      default:
        return sincronia.em
          ? `sincronizado às ${new Date(sincronia.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
          : "pronto para sincronizar";
    }
  })();

  function ligarSincronismo() {
    const nova = gerarChave();
    definirChaveDeSincronia(nova);
    void executarSincronizacao();
    definirRecado("Sincronismo ligado. Copie a chave e use-a no outro aparelho.");
  }

  function conectarComChave() {
    if (!chaveEhValida(chaveDigitada)) {
      definirRecado("Essa chave não parece completa — são 32 letras e números.");
      return;
    }
    definirChaveDeSincronia(formatarChave(chaveDigitada));
    definirChaveDigitada("");
    void executarSincronizacao();
    definirRecado("Aparelho conectado. O planner dos dois lados será juntado.");
  }

  async function copiarChave() {
    if (!sincronia.chave) return;
    try {
      await navigator.clipboard.writeText(sincronia.chave);
      definirRecado("Chave copiada.");
    } catch {
      definirRecado("Não consegui copiar — selecione a chave e copie à mão.");
    }
  }

  async function exportarPlanilha() {
    const { exportarSemana, nomeDoArquivo } = await import("@/lib/planilha/exportar");
    const dados = await exportarSemana(planner, semanaId);
    baixar(
      new Blob([dados as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      nomeDoArquivo(planner, semanaId),
    );
    definirRecado("Planilha exportada no layout original.");
  }

  async function importarPlanilha(arquivo: File) {
    const { importarPlanilha: ler } = await import("@/lib/planilha/importar");
    const resultado = await ler(await arquivo.arrayBuffer(), semanaId);
    aplicar((p) => {
      const comSemana = garantirSemana(p, resultado.semanaId);
      const mesId = mesDaSemana(resultado.semanaId);
      return {
        ...comSemana,
        semanas: { ...comSemana.semanas, [resultado.semanaId]: resultado.semana },
        metasMensais: resultado.metaMensal
          ? { ...comSemana.metasMensais, [mesId]: resultado.metaMensal }
          : comSemana.metasMensais,
      };
    });
    router.push(`/semana/${resultado.semanaId}/metas`);
    definirRecado(
      resultado.avisos.length
        ? `Importado com ${resultado.avisos.length} aviso(s): ${resultado.avisos[0]}`
        : "Planilha importada.",
    );
  }

  function exportarBackup() {
    baixar(
      new Blob([JSON.stringify(planner, null, 2)], { type: "application/json" }),
      `iplanner-backup-${new Date().toISOString().slice(0, 10)}.json`,
    );
  }

  async function restaurarBackup(arquivo: File) {
    try {
      const dados = JSON.parse(await arquivo.text()) as Planner;
      if (!dados || typeof dados !== "object" || !("semanas" in dados)) {
        definirRecado("Esse arquivo não parece um backup do iPlanner.");
        return;
      }
      substituir(dados);
      definirRecado("Backup restaurado.");
    } catch {
      definirRecado("Não consegui ler esse arquivo.");
    }
  }

  return (
    <dialog className="painel" ref={ref} onClose={aoFechar}>
      <header>
        <h2>Ajustes</h2>
        <span className="eyebrow">versão {VERSAO}</span>
      </header>

      <div className="corpo">
        <label className="campo">
          <span>Nome de quem planeja</span>
          <input
            value={planner.perfil.nome}
            placeholder="aparece no cabeçalho e no nome do arquivo exportado"
            onChange={(e) => aplicar((p) => definirPerfil(p, { nome: e.target.value }), { fundir: "perfil-nome" })}
          />
        </label>

        <label className="campo">
          <span>Como chamar a dupla</span>
          <input
            value={planner.perfil.rotuloDupla}
            placeholder="Dupla"
            onChange={(e) =>
              aplicar((p) => definirPerfil(p, { rotuloDupla: e.target.value }), { fundir: "perfil-dupla" })
            }
          />
        </label>

        <label className="campo">
          <span>Régua de horários</span>
          <select
            value={planner.ajustes.presetHorarios}
            onChange={(e) =>
              aplicar((p) => definirAjustes(p, { presetHorarios: e.target.value as PresetHorarios }))
            }
          >
            <option value="planilha">Como na planilha (7h–00h, meia em meia das 9h às 21h)</option>
            <option value="meia-hora">Meia em meia hora, das 6h às 00h</option>
            <option value="hora">De hora em hora, das 6h às 00h</option>
          </select>
        </label>

        <div className="campo">
          <span>Tamanho da letra</span>
          <div className="linha-botoes" style={{ alignItems: "center" }}>
            <button type="button" className="botao" onClick={() => mudarEscala(-0.1)} aria-label="Diminuir">
              A−
            </button>
            <span className="num" style={{ minWidth: "48px", textAlign: "center", fontSize: "13px" }}>
              {Math.round(escala * 100)}%
            </span>
            <button type="button" className="botao" onClick={() => mudarEscala(0.1)} aria-label="Aumentar">
              A+
            </button>
            <button type="button" className="botao" onClick={() => definirEscala(1)}>
              Normal
            </button>
          </div>
          <p className="nota">
            Cresce tudo junto — letra, faixas de horário e blocos — para a grade continuar
            batendo com o texto. De 80% a 180%.
          </p>
        </div>

        <label className="campo">
          <span>Tema</span>
          <select
            value={planner.ajustes.tema}
            onChange={(e) => aplicar((p) => definirAjustes(p, { tema: e.target.value as Tema }))}
          >
            <option value="sistema">Como o sistema</option>
            <option value="claro">Claro</option>
            <option value="escuro">Escuro</option>
          </select>
        </label>

        <div className="campo">
          <span>Sincronizar entre aparelhos</span>
          {sincronia.chave ? (
            <>
              <div className="chave-sincronia">{sincronia.chave}</div>
              <div className="linha-botoes">
                <button type="button" className="botao" onClick={() => void copiarChave()}>
                  Copiar chave
                </button>
                <button
                  type="button"
                  className="botao"
                  onClick={() => void executarSincronizacao()}
                  disabled={sincronia.estado === "sincronizando"}
                >
                  Sincronizar agora
                </button>
                <button
                  type="button"
                  className="botao perigo"
                  onClick={() => {
                    definirChaveDeSincronia(null);
                    definirRecado("Sincronismo desligado aqui. O planner deste aparelho continua.");
                  }}
                >
                  Desligar aqui
                </button>
              </div>
              <p className="nota">
                {descricaoDaSincronia}. No outro aparelho, abra os Ajustes e cole esta chave em
                “Conectar com uma chave”. Quem tiver a chave enxerga o planner: trate-a como
                senha e não a mande por grupo.
              </p>
            </>
          ) : (
            <>
              <div className="linha-botoes">
                <button type="button" className="botao principal" onClick={ligarSincronismo}>
                  Ligar sincronismo
                </button>
              </div>
              <p className="nota">
                Liga aqui, copia a chave e cola no outro aparelho. Os dois passam a ver o mesmo
                planner, cada um continua funcionando offline, e o que foi escrito nos dois lados é
                juntado — não substituído.
              </p>
              <label className="campo">
                <span>Conectar com uma chave</span>
                <input
                  value={chaveDigitada}
                  onChange={(e) => definirChaveDigitada(e.target.value)}
                  placeholder="ABCD-EFGH-…"
                  spellCheck={false}
                  autoComplete="off"
                />
              </label>
              <div className="linha-botoes">
                <button type="button" className="botao" onClick={conectarComChave}>
                  Conectar este aparelho
                </button>
              </div>
            </>
          )}
        </div>

        <div className="campo">
          <span>Planilha</span>
          <div className="linha-botoes">
            <button type="button" className="botao" onClick={() => void exportarPlanilha()}>
              Exportar esta semana (.xlsx)
            </button>
            <button type="button" className="botao" onClick={() => entradaPlanilha.current?.click()}>
              Importar planilha
            </button>
            <button type="button" className="botao" onClick={() => window.print()}>
              Imprimir
            </button>
          </div>
          <p className="nota">
            A exportação sai no mesmo layout do seu arquivo: oito abas, moldura escura, faixas
            cinza e os blocos como células mescladas. A importação lê tanto essa exportação quanto
            as planilhas que você já tem.
          </p>
          <input
            ref={entradaPlanilha}
            type="file"
            accept=".xlsx"
            hidden
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) void importarPlanilha(arquivo);
              e.target.value = "";
            }}
          />
        </div>

        <div className="campo">
          <span>Backup</span>
          <div className="linha-botoes">
            <button type="button" className="botao" onClick={exportarBackup}>
              Salvar backup (.json)
            </button>
            <button type="button" className="botao" onClick={() => entradaBackup.current?.click()}>
              Restaurar backup
            </button>
          </div>
          <p className="nota">
            Tudo fica só neste aparelho, sem login e sem servidor. O backup é a maneira de levar o
            planner para outro navegador.
          </p>
          <input
            ref={entradaBackup}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) void restaurarBackup(arquivo);
              e.target.value = "";
            }}
          />
        </div>

        {recado ? <p className="nota">{recado}</p> : null}

        <div className="linha-botoes">
          <button type="button" className="botao principal" onClick={aoFechar}>
            Fechar
          </button>
        </div>
      </div>
    </dialog>
  );
}
