"use client";

import { useDeferredValue, useMemo, useState } from "react";

import { usePlanner } from "@/ganchos/planner";
import {
  ABREVIACOES_DIAS,
  diaEmCurso,
  formatarDataBR,
  nomeDoMesComAno,
  semanasDoMes,
  slugDoDia,
} from "@/lib/dominio/datas";
import {
  exportarTextoDoDiario,
  nomeDoArquivoDoDiario,
  procurarNoDiario,
  sumarioDoDiario,
} from "@/lib/dominio/diario";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import { baixar } from "@/lib/navegador/baixar";
import { EloDeLeitura, SeletorDeLeitura } from "./leituras";

const ONDE: Record<string, string> = { titulo: "título", dia: "", avaliacao: "avaliação" };

/** A leitura "Tudo": o sumário do caderno, com busca. */
export function SumarioDoDiario() {
  const planner = usePlanner();
  const [termo, definirTermo] = useState("");
  // A busca percorre anos de texto: digitar não pode esperar por ela.
  const termoAdiado = useDeferredValue(termo);

  const linhas = useMemo(() => sumarioDoDiario(planner), [planner]);
  const achados = useMemo(() => procurarNoDiario(planner, termoAdiado), [planner, termoAdiado]);
  const total = linhas.reduce((soma, l) => soma + l.diasEscritos, 0);
  const maisAntigo = linhas[linhas.length - 1];
  const buscando = termoAdiado.trim().length >= 2;

  return (
    <div className="pagina-diario">
      <div className="pagehead">
        <div>
          <div className="eyebrow">Diário</div>
          <h1 className="day">Sumário</h1>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Escritos</div>
          <div className="date">
            {total} <span style={{ color: "var(--ink-3)" }}>dia{total === 1 ? "" : "s"}</span>
          </div>
        </div>
      </div>

      <SeletorDeLeitura atual="tudo" />

      <label className="busca">
        <span className="sc">Procurar</span>
        <input
          type="search"
          value={termo}
          onChange={(e) => definirTermo(e.target.value)}
          placeholder="procurar no diário"
          aria-label="Procurar no diário"
          autoComplete="off"
        />
      </label>

      <article className="releitura">
        {buscando ? (
          <>
            <p className="contagem">
              {achados.length === 0
                ? "nada encontrado"
                : `${achados.length}${achados.length === 200 ? "+" : ""} trecho${achados.length === 1 ? "" : "s"}`}
            </p>
            <ol className="achados">
              {achados.map((a, i) => (
                <li key={`${a.data}-${a.onde}-${i}`}>
                  <EloDeLeitura
                    href={
                      a.onde === "avaliacao"
                        ? `/semana/${a.semanaId}/diario#semana`
                        : `/semana/${a.semanaId}/${slugDoDia(a.data)}`
                    }
                  >
                    <span className="num">
                      {ABREVIACOES_DIAS[slugDoDia(a.data)].toLowerCase()} {formatarDataBR(a.data)}
                      {ONDE[a.onde] ? ` · ${ONDE[a.onde]}` : ""}
                    </span>
                    <span className="trecho">
                      {a.antes}
                      <mark>{a.achado}</mark>
                      {a.depois}
                    </span>
                  </EloDeLeitura>
                </li>
              ))}
            </ol>
          </>
        ) : linhas.length === 0 ? (
          <p className="sem-registro">
            Nada escrito ainda. O diário de cada dia fica na página “Anotações / Diário”, ao lado da
            grade de horários.
          </p>
        ) : (
          <>
            <ol className="indice">
              {linhas.map((linha) => (
                <li key={linha.mes}>
                  <EloDeLeitura href={`/semana/${semanasDoMes(linha.mes)[0]}/diario#mes`}>
                    <span className="nome">{nomeDoMesComAno(linha.mes)}</span>
                    <span className="pontos" aria-hidden="true" />
                    <span className="num">
                      {linha.diasEscritos} dia{linha.diasEscritos === 1 ? "" : "s"}
                      {linha.avaliacoes ? ` · ${linha.avaliacoes} aval.` : ""}
                    </span>
                  </EloDeLeitura>
                </li>
              ))}
            </ol>
            {maisAntigo ? (
              <EloDeLeitura className="seguir" href={`/semana/${semanasDoMes(maisAntigo.mes)[0]}/diario#mes`}>
                ler do começo ›
              </EloDeLeitura>
            ) : null}
          </>
        )}
      </article>

      {linhas.length > 0 ? (
        <div className="acoes-diario">
          <div className="linha-botoes">
            <button
              type="button"
              className="botao mini"
              onClick={() =>
                baixar(
                  new Blob([exportarTextoDoDiario(planner, "tudo", diaEmCurso(), blocosDoDia)], {
                    type: "text/plain;charset=utf-8",
                  }),
                  nomeDoArquivoDoDiario(planner, "tudo"),
                )
              }
            >
              Baixar tudo em .txt
            </button>
          </div>
          <p className="nota">
            O arquivo leva o texto aberto, como o backup. Guarde-o onde só você tenha acesso.
          </p>
        </div>
      ) : null}
    </div>
  );
}
