"use client";

import Link from "next/link";
import { useEffect } from "react";

import { useAplicar, useDiaEmCurso, usePlanner } from "@/ganchos/planner";
import {
  diasDaSemana,
  intervaloDaSemana,
  mesDaSemana,
  nomeDoMes,
  semanasDoMes,
  somarSemanas,
} from "@/lib/dominio/datas";
import {
  ehUltimaSemanaDoMes,
  exportarTextoDoDiario,
  marcarComoRelida,
  nomeDoArquivoDoDiario,
  releituraDaSemana,
  semanaParaReler,
} from "@/lib/dominio/diario";
import { atualizarSemana, pegarSemana } from "@/lib/dominio/planner";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import type { EstadoCompromisso, SemanaId } from "@/lib/dominio/tipos";
import { baixar } from "@/lib/navegador/baixar";
import { FolhaPautada } from "./folha-pautada";
import { FolhaRelida } from "./folha-relida";
import { EloDeLeitura, SeletorDeLeitura } from "./leituras";

const ESTADO: Record<EstadoCompromisso, string> = {
  aberto: "",
  realizado: "realizado",
  adiado: "adiado",
};

/** Página esquerda da leitura "Semana": os sete dias passados a limpo. */
export function ReleituraDaSemana({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  // Até saber a data no aparelho, a semana aparece inteira.
  const hoje = useDiaEmCurso() ?? diasDaSemana(semanaId)[6]!;
  const releitura = releituraDaSemana(planner, semanaId, hoje, blocosDoDia);
  const mes = mesDaSemana(semanaId);
  const pendente = semanaParaReler(planner, hoje);

  // Abrir a semana que tinha a fita é o que a apaga — aqui e nos outros aparelhos.
  useEffect(() => {
    if (pendente !== semanaId) return;
    const timer = setTimeout(
      () => aplicar((p) => marcarComoRelida(p, semanaId), { semHistorico: true }),
      600,
    );
    return () => clearTimeout(timer);
  }, [aplicar, pendente, semanaId]);

  const futura = semanaId > hoje;

  return (
    <div className="pagina-diario">
      <div className="pagehead">
        <div>
          <div className="eyebrow">
            Diário · Mês: <b>{nomeDoMes(mes)}</b>
          </div>
          <h1 className="day">{intervaloDaSemana(semanaId)}</h1>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Escritos</div>
          <div className="date">
            {releitura.diasEscritos}
            <span style={{ color: "var(--ink-3)" }}>/{releitura.dias.length || 7}</span>
          </div>
        </div>
      </div>

      <SeletorDeLeitura atual="semana" />

      <article className="releitura">
        {futura ? (
          <p className="sem-registro">Esta semana ainda não começou.</p>
        ) : (
          releitura.dias.map((folha) => <FolhaRelida key={folha.data} folha={folha} />)
        )}

        {releitura.compromissos.length > 0 ? (
          <section className="pe-da-semana">
            <div className="band single">
              <span className="sc">Compromissos para nos concentrar</span>
            </div>
            <ul>
              {releitura.compromissos.map((c, i) => (
                <li key={i} className={c.estado}>
                  {c.texto}
                  {ESTADO[c.estado] ? <span className="estado">{ESTADO[c.estado]}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    </div>
  );
}

/** Página direita da leitura "Semana": a Avaliação e o que fazer com a semana relida. */
export function AvaliacaoDaSemana({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const semana = pegarSemana(planner, semanaId);
  const hojeNoAparelho = useDiaEmCurso();
  const hoje = hojeNoAparelho ?? diasDaSemana(semanaId)[6]!;
  const mes = mesDaSemana(semanaId);
  const ultimaDoMes = Boolean(hojeNoAparelho) && ehUltimaSemanaDoMes(semanaId) && diasDaSemana(semanaId)[6]! <= hoje;

  const baixarTexto = () => {
    const alvo = { semana: semanaId };
    baixar(
      new Blob([exportarTextoDoDiario(planner, alvo, hoje, blocosDoDia)], { type: "text/plain;charset=utf-8" }),
      nomeDoArquivoDoDiario(planner, alvo),
    );
  };

  return (
    <div className="pagina-diario">
      <div className="bandrow" style={{ gridTemplateColumns: "1fr", marginTop: 0 }}>
        <div className="band single">
          <span className="sc centro">Avaliação da semana</span>
        </div>
      </div>

      <FolhaPautada
        valor={semana?.avaliacao ?? ""}
        aoMudar={(valor) =>
          aplicar((p) => atualizarSemana(p, semanaId, (s) => ({ ...s, avaliacao: valor })), {
            fundir: `avaliacao:${semanaId}`,
          })
        }
        placeholder="relida a semana: o que cumpri, o que ficou, o que muda na próxima…"
        rotulo="Avaliação da semana"
        linhas={16}
      />

      <div className="acoes-diario">
        <div className="linha-botoes">
          <button type="button" className="botao mini" onClick={() => window.print()}>
            Imprimir
          </button>
          <button type="button" className="botao mini" onClick={baixarTexto}>
            Baixar .txt
          </button>
        </div>
        <Link className="seguir" href={`/semana/${somarSemanas(semanaId, 1)}/metas`}>
          planejar a semana seguinte › Metas
        </Link>
        {ultimaDoMes ? (
          <EloDeLeitura className="seguir" href={`/semana/${semanasDoMes(mes)[0] ?? semanaId}/diario#mes`}>
            fim de {nomeDoMes(mes).toLowerCase()} · reler o mês ›
          </EloDeLeitura>
        ) : null}
      </div>
    </div>
  );
}
