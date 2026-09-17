"use client";

import Link from "next/link";

import { useDiaEmCurso, useFaixas, usePlanner } from "@/ganchos/planner";
import {
  ABREVIACOES_DIAS,
  diasDaSemana,
  intervaloDaSemana,
  slugDoDia,
} from "@/lib/dominio/datas";
import { indiceDeInicio, quantidadeDeFaixas } from "@/lib/dominio/horarios";
import { pegarSemana } from "@/lib/dominio/planner";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import type { SemanaId, Tinta } from "@/lib/dominio/tipos";

const CLASSE_DE_TINTA: Record<Tinta, string> = {
  trabalho: "azul",
  estudo: "sepia",
  igreja: "oliva",
  casa: "verde",
  saude: "tijolo",
  lazer: "grafite",
};

/**
 * A semana inteira de relance — o que a planilha não conseguia mostrar, porque
 * cada dia era uma aba separada.
 */
export function PanoramaDaSemana({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const faixas = useFaixas();
  const semana = pegarSemana(planner, semanaId);
  const hoje = useDiaEmCurso();
  const dias = diasDaSemana(semanaId);
  // Os compromissos que se repetem também contam: eles não estão gravados no dia.
  const blocosPorDia = Object.fromEntries(dias.map((data) => [data, blocosDoDia(planner, data)]));

  const totalBlocos = dias.reduce((soma, data) => soma + (blocosPorDia[data]?.length ?? 0), 0);
  const feitos = dias.reduce(
    (soma, data) => soma + (blocosPorDia[data]?.filter((b) => b.estado === "feito").length ?? 0),
    0,
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Panorama</div>
          <h1 className="day">{intervaloDaSemana(semanaId)}</h1>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Blocos</div>
          <div className="date">
            {feitos}
            <span style={{ color: "var(--ink-3)" }}>/{totalBlocos}</span>
          </div>
        </div>
      </div>

      <div className="pano cabeca" style={{ marginTop: "10px", border: "none" }}>
        <div>
          <span className="sc" style={{ fontSize: "8.5px" }}>
            Hora
          </span>
        </div>
        {dias.map((data) => (
          <div key={data}>
            <span className="sc" style={{ fontSize: "8.5px" }}>
              {ABREVIACOES_DIAS[slugDoDia(data)]}
            </span>
            <span className="n">{data.slice(8, 10)}</span>
          </div>
        ))}
      </div>

      <div className="pano" style={{ "--faixas": faixas.length } as React.CSSProperties}>
        <div className="tempos">
          {faixas.map((faixa) => (
            <div key={faixa.inicio} className={faixa.cheia ? "t hour" : "t half"}>
              {faixa.cheia ? faixa.rotulo : ""}
            </div>
          ))}
        </div>

        {dias.map((data) => {
          return (
            <div key={data} className={`coluna${data === hoje ? " hoje" : ""}`}>
              {(blocosPorDia[data] ?? []).map((bloco) => {
                const primeiro = indiceDeInicio(faixas, bloco.inicio);
                const quantidade = quantidadeDeFaixas(faixas, bloco.inicio, bloco.fim);
                return (
                  <Link
                    key={bloco.id}
                    href={`/semana/${semanaId}/${slugDoDia(data)}`}
                    className={`mini ${bloco.tinta ? CLASSE_DE_TINTA[bloco.tinta] : "grafite"}${
                      bloco.faixa === "alternativo" ? " alt" : ""
                    }`}
                    style={
                      {
                        "--i": primeiro,
                        "--n": quantidade,
                        "--tinta": `var(--t-${bloco.tinta ? CLASSE_DE_TINTA[bloco.tinta] : "grafite"})`,
                      } as React.CSSProperties
                    }
                    title={bloco.texto}
                  >
                    {bloco.texto}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="pano-resumo">
        <section>
          <h2>Compromissos para nos concentrar</h2>
          <ul style={{ margin: 0, paddingLeft: "16px" }}>
            {(semana?.compromissos ?? [])
              .filter((c) => c.texto.trim())
              .map((c) => (
                <li
                  key={c.id}
                  style={{
                    textDecoration: c.estado === "realizado" ? "line-through" : "none",
                    color: c.estado === "adiado" ? "var(--acc)" : "var(--ink)",
                  }}
                >
                  {c.texto}
                </li>
              ))}
            {(semana?.compromissos ?? []).filter((c) => c.texto.trim()).length === 0 ? (
              <li style={{ color: "var(--ink-3)", fontStyle: "italic", listStyle: "none", marginLeft: "-16px" }}>
                nada escrito ainda — comece pela aba Metas
              </li>
            ) : null}
          </ul>
        </section>

        <section>
          <h2>Compromissos adiados</h2>
          <ul style={{ margin: 0, paddingLeft: "16px" }}>
            {(semana?.adiados ?? [])
              .filter((a) => !a.resolvido && a.texto.trim())
              .map((a) => (
                <li key={a.id}>
                  {a.texto}
                  {a.prazo ? (
                    <span className="num" style={{ color: "var(--ink-3)", paddingLeft: "6px" }}>
                      {a.prazo.split("-").reverse().slice(0, 2).join("/")}
                    </span>
                  ) : null}
                </li>
              ))}
            {(semana?.adiados ?? []).filter((a) => !a.resolvido && a.texto.trim()).length === 0 ? (
              <li style={{ color: "var(--ink-3)", fontStyle: "italic", listStyle: "none", marginLeft: "-16px" }}>
                nada pendente
              </li>
            ) : null}
          </ul>
        </section>

        <section>
          <h2>Diário da semana</h2>
          <ul style={{ margin: 0, paddingLeft: "16px" }}>
            {dias
              .filter((data) => (semana?.dias[data]?.diario ?? "").trim())
              .map((data) => (
                <li key={data}>
                  <span className="num" style={{ color: "var(--ink-3)", paddingRight: "6px" }}>
                    {ABREVIACOES_DIAS[slugDoDia(data)].toLowerCase()}
                  </span>
                  {(semana?.dias[data]?.diario ?? "").split("\n").filter(Boolean).length} linha
                  {(semana?.dias[data]?.diario ?? "").split("\n").filter(Boolean).length === 1 ? "" : "s"}
                </li>
              ))}
            {dias.filter((data) => (semana?.dias[data]?.diario ?? "").trim()).length === 0 ? (
              <li style={{ color: "var(--ink-3)", fontStyle: "italic", listStyle: "none", marginLeft: "-16px" }}>
                nenhuma anotação esta semana
              </li>
            ) : null}
          </ul>
        </section>
      </div>
    </>
  );
}
