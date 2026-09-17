"use client";

import { getISOWeek } from "date-fns";
import Link from "next/link";

import { useAplicar, useDiaEmCurso, usePlanner } from "@/ganchos/planner";
import {
  deISO,
  intervaloCurtoDaSemana,
  intervaloDaSemana,
  mesDaSemana,
  nomeDoMes,
  nomeDoMesComAno,
  semanasDoMes,
} from "@/lib/dominio/datas";
import { semanaParaReler } from "@/lib/dominio/diario";
import { definirMetaMensal, definirMetaSemanal, indicadoresDaSemana, progresso } from "@/lib/dominio/indicadores";
import {
  adicionarAdiado,
  adicionarCompromisso,
  adicionarLinha,
  alternarAdiadoResolvido,
  definirAdiado,
  definirCabecalho,
  definirEstadoDoCompromisso,
  definirLinha,
  definirTextoDoCompromisso,
  removerAdiado,
  removerCompromisso,
  removerLinha,
  type ListaDeLinhas,
} from "@/lib/dominio/metas";
import { atualizarSemana, pegarSemana } from "@/lib/dominio/planner";
import type { EstadoCompromisso, SemanaId } from "@/lib/dominio/tipos";

const LINHAS_COMPROMISSOS = 13;
const LINHAS_ADIADOS = 4;
const LINHAS_OUTRAS = 3;

const MARCA: Record<EstadoCompromisso, string> = {
  aberto: "·",
  realizado: "✓",
  adiado: "→",
};

const PROXIMO_ESTADO: Record<EstadoCompromisso, EstadoCompromisso> = {
  aberto: "realizado",
  realizado: "adiado",
  adiado: "aberto",
};

function completar<T>(itens: T[], minimo: number): (T | null)[] {
  const faltam = Math.max(0, minimo - itens.length);
  return [...itens, ...Array.from({ length: faltam }, () => null)];
}

export function PaginaDeMetas({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const semana = pegarSemana(planner, semanaId);
  const indicadores = indicadoresDaSemana(planner, semanaId);
  // O prazo vence no fim do dia do planner (04h), como a grade.
  const hojeNoAparelho = useDiaEmCurso();
  const hoje = hojeNoAparelho ?? "";
  const paraReler = hojeNoAparelho ? semanaParaReler(planner, hojeNoAparelho) : null;

  const mesId = mesDaSemana(semanaId);
  const semanasDoMesAtual = semanasDoMes(mesId);
  const primeira = semanasDoMesAtual[0];
  const ultima = semanasDoMesAtual[semanasDoMesAtual.length - 1];

  const mudarSemana = (transformar: Parameters<typeof atualizarSemana>[2], fundir?: string) =>
    aplicar((p) => atualizarSemana(p, semanaId, transformar), fundir ? { fundir } : undefined);

  const compromissos = completar(semana?.compromissos ?? [], LINHAS_COMPROMISSOS);
  const metasEPlanos = completar(semana?.metasEPlanos ?? [], LINHAS_COMPROMISSOS);
  const adiados = completar(semana?.adiados ?? [], LINHAS_ADIADOS);
  const outrasMetas = completar(semana?.outrasMetas ?? [], LINHAS_OUTRAS);

  const cabecalho = semana?.cabecalho ?? {};
  const valorDoCampo = (campo: keyof typeof cabecalho, automatico: string) =>
    cabecalho[campo] ?? automatico;

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Metas e planos Semanais e Mensais</div>
          <h1 className="day">
            Semana de {intervaloCurtoDaSemana(semanaId).replace(" – ", " a ").replaceAll("/", "/")}
          </h1>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Semana</div>
          <div className="date">
            {getISOWeek(deISO(semanaId))} <span style={{ color: "var(--ink-3)" }}>/ {mesId.slice(0, 4)}</span>
          </div>
        </div>
      </div>

      {paraReler && paraReler < semanaId ? (
        // A semana recomeça em Metas: é aqui que o método pede para olhar a anterior.
        <Link className="aviso-releitura" href={`/semana/${paraReler}/diario#semana`}>
          A semana de {intervaloDaSemana(paraReler)} está pronta para reler ›
        </Link>
      ) : null}

      <div className="periodo">
        <div>
          <div className="eyebrow">Mês:</div>
          <input
            className="v"
            value={valorDoCampo("mes", nomeDoMesComAno(mesId))}
            onChange={(e) => mudarSemana((s) => definirCabecalho(s, "mes", e.target.value), "cab-mes")}
            aria-label="Mês"
          />
        </div>
        <div>
          <div className="eyebrow">Primeira Semana</div>
          <input
            className="v"
            value={valorDoCampo("primeiraSemana", primeira ? intervaloCurtoDaSemana(primeira) : "")}
            onChange={(e) =>
              mudarSemana((s) => definirCabecalho(s, "primeiraSemana", e.target.value), "cab-pri")
            }
            aria-label="Primeira semana do mês"
          />
        </div>
        <div>
          <div className="eyebrow">Última Semana</div>
          <input
            className="v"
            value={valorDoCampo("ultimaSemana", ultima ? intervaloCurtoDaSemana(ultima) : "")}
            onChange={(e) =>
              mudarSemana((s) => definirCabecalho(s, "ultimaSemana", e.target.value), "cab-ult")
            }
            aria-label="Última semana do mês"
          />
        </div>
      </div>

      <div className="cols">
        <div className="colhead" style={{ gridColumn: "1 / -1" }}>
          <div className="band">
            <span className="sc">Compromissos para nos concentrar</span>
          </div>
          <div className="band">
            <span className="sc">Metas e Planos</span>
          </div>
        </div>

        <div className="colbody">
          {compromissos.map((compromisso, indice) => (
            <div
              key={compromisso?.id ?? `vazio-${indice}`}
              className={[
                "it",
                compromisso ? "" : "vazio",
                compromisso?.estado === "realizado" ? "ok" : "",
                compromisso?.estado === "adiado" ? "adiado" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <button
                type="button"
                className="mk"
                title="aberto → realizado → adiado"
                onClick={() => {
                  if (!compromisso) return;
                  mudarSemana((s) =>
                    definirEstadoDoCompromisso(s, compromisso.id, PROXIMO_ESTADO[compromisso.estado]),
                  );
                }}
              >
                {compromisso ? MARCA[compromisso.estado] : "·"}
              </button>
              <input
                className="tx"
                value={compromisso?.texto ?? ""}
                placeholder="novo compromisso"
                onChange={(e) => {
                  const valor = e.target.value;
                  if (compromisso) {
                    mudarSemana(
                      (s) => definirTextoDoCompromisso(s, compromisso.id, valor),
                      `com-${compromisso.id}`,
                    );
                  } else {
                    mudarSemana((s) => adicionarCompromisso(s, valor));
                  }
                }}
              />
              {compromisso ? (
                <button
                  type="button"
                  className="lixo"
                  aria-label="Remover compromisso"
                  onClick={() => mudarSemana((s) => removerCompromisso(s, compromisso.id))}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <ListaSimples
          itens={metasEPlanos}
          lista="metasEPlanos"
          espaçoReservado="nova meta ou plano"
          mudarSemana={mudarSemana}
        />
      </div>

      <div className="ind">
        <table>
          <thead>
            <tr>
              <th className="lead" colSpan={2}>
                Indicadores
              </th>
              <th>Meta Mensal</th>
              <th>Realizado</th>
              <th>Meta Semanal</th>
              <th>Meta Semanal Realizado</th>
            </tr>
          </thead>
          <tbody>
            {(["realizados", "adiados"] as const).map((campo, indice) => {
              const contagemSemana = indicadores.semana[campo];
              const contagemMes = indicadores.mes[campo];
              const metaSemanal = indicadores.metaSemanal[campo];
              const metaMensal = indicadores.metaMensal[campo];
              const fracao = progresso(contagemSemana, metaSemanal);

              return (
                <tr key={campo}>
                  {indice === 0 ? (
                    <td className="k rowspan" rowSpan={2}>
                      Compromissos
                    </td>
                  ) : null}
                  <td className="k">{campo === "realizados" ? "Realizados" : "Adiados"}</td>
                  <td className="n typed">
                    <input
                      type="number"
                      min={0}
                      value={metaMensal ?? ""}
                      placeholder="–"
                      onChange={(e) =>
                        aplicar((p) =>
                          definirMetaMensal(
                            p,
                            mesId,
                            campo,
                            e.target.value === "" ? null : Number(e.target.value),
                          ),
                        )
                      }
                      aria-label={`Meta mensal de compromissos ${campo}`}
                    />
                  </td>
                  <td className="n counted">
                    {contagemMes}
                    {metaMensal !== null ? <span className="of"> / {metaMensal}</span> : null}
                  </td>
                  <td className="n typed">
                    <input
                      type="number"
                      min={0}
                      value={metaSemanal ?? ""}
                      placeholder="–"
                      onChange={(e) =>
                        aplicar((p) =>
                          definirMetaSemanal(
                            p,
                            semanaId,
                            campo,
                            e.target.value === "" ? null : Number(e.target.value),
                          ),
                        )
                      }
                      aria-label={`Meta semanal de compromissos ${campo}`}
                    />
                  </td>
                  <td className="wide">
                    <div className="regua">
                      <span className="num" style={{ fontSize: "12px" }}>
                        {contagemSemana}
                      </span>
                      <span className="track">
                        <i style={{ width: `${Math.round((fracao ?? 0) * 100)}%` }} />
                        {indicadores.serie.map((ponto, posicao) =>
                          posicao === 0 ? null : (
                            <b
                              key={ponto.semana}
                              style={{ left: `${(posicao / indicadores.serie.length) * 100}%` }}
                            />
                          ),
                        )}
                        {metaSemanal ? <u style={{ left: "100%" }} /> : null}
                      </span>
                      <span className="pct">
                        {fracao === null ? "–" : `${Math.round(fracao * 100)}%`}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="adi">
        <div className="head">
          <div className="band">
            <span className="sc">Compromissos Adiados</span>
          </div>
          <div className="band">
            <span className="sc">Prazo para cumprir</span>
          </div>
        </div>
        <div className="body">
          {adiados.map((adiado, indice) => {
            const atrasado = Boolean(adiado?.prazo && !adiado.resolvido && adiado.prazo < hoje);
            return (
              <div
                key={adiado?.id ?? `adiado-vazio-${indice}`}
                className={`r${atrasado ? " atrasado" : ""}`}
              >
                <div className="c1">
                  <button
                    type="button"
                    className="mk"
                    title="Marcar como cumprido"
                    onClick={() => adiado && mudarSemana((s) => alternarAdiadoResolvido(s, adiado.id))}
                  >
                    {adiado ? (adiado.resolvido ? "✓" : "→") : "·"}
                  </button>
                  <input
                    className="tx"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 0,
                      background: "transparent",
                      font: "inherit",
                      color: "inherit",
                      outline: "none",
                      textDecoration: adiado?.resolvido ? "line-through" : "none",
                    }}
                    value={adiado?.texto ?? ""}
                    placeholder="o que ficou para depois"
                    onChange={(e) => {
                      const valor = e.target.value;
                      if (adiado) mudarSemana((s) => definirAdiado(s, adiado.id, { texto: valor }), `adi-${adiado.id}`);
                      else mudarSemana((s) => adicionarAdiado(s, valor));
                    }}
                  />
                  {adiado?.herdadoDe ? <span className="herdado">semana passada</span> : null}
                  {adiado ? (
                    <button
                      type="button"
                      className="lixo"
                      aria-label="Remover"
                      onClick={() => mudarSemana((s) => removerAdiado(s, adiado.id))}
                    >
                      ×
                    </button>
                  ) : null}
                </div>
                <div className="c2">
                  {adiado ? (
                    <input
                      type="date"
                      value={adiado.prazo ?? ""}
                      onChange={(e) =>
                        mudarSemana((s) =>
                          definirAdiado(s, adiado.id, { prazo: e.target.value || null }),
                        )
                      }
                      aria-label="Prazo para cumprir"
                    />
                  ) : null}
                  {atrasado ? <span className="flag">atrasado</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="outras">
        <div className="band single">
          <span className="sc">
            Outras Metas Pessoais ou da {planner.perfil.rotuloDupla || "Dupla"}
          </span>
        </div>
        <div className="body">
          {outrasMetas.map((linha, indice) => (
            <div
              key={linha?.id ?? `outra-vazia-${indice}`}
              className={`it${linha?.feito ? " ok" : ""}`}
            >
              <button
                type="button"
                className="mk"
                onClick={() =>
                  linha &&
                  mudarSemana((s) => definirLinha(s, "outrasMetas", linha.id, { feito: !linha.feito }))
                }
              >
                {linha?.feito ? "✓" : "·"}
              </button>
              <input
                className="tx"
                value={linha?.texto ?? ""}
                placeholder={`meta pessoal ou da ${planner.perfil.rotuloDupla || "dupla"}`}
                onChange={(e) => {
                  const valor = e.target.value;
                  if (linha) mudarSemana((s) => definirLinha(s, "outrasMetas", linha.id, { texto: valor }), `out-${linha.id}`);
                  else mudarSemana((s) => adicionarLinha(s, "outrasMetas", valor));
                }}
              />
              {linha ? (
                <button
                  type="button"
                  className="lixo"
                  aria-label="Remover"
                  onClick={() => mudarSemana((s) => removerLinha(s, "outrasMetas", linha.id))}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <p className="nota" style={{ marginTop: "10px" }}>
        {nomeDoMes(mesId)}: {indicadores.mes.realizados} compromissos realizados e{" "}
        {indicadores.mes.adiados} adiados em {indicadores.serie.length} semanas.
      </p>
    </>
  );
}

function ListaSimples({
  itens,
  lista,
  espaçoReservado,
  mudarSemana,
}: {
  itens: ({ id: string; texto: string; feito?: boolean } | null)[];
  lista: ListaDeLinhas;
  espaçoReservado: string;
  mudarSemana: (transformar: Parameters<typeof atualizarSemana>[2], fundir?: string) => void;
}) {
  return (
    <div className="colbody">
      {itens.map((linha, indice) => (
        <div key={linha?.id ?? `${lista}-vazia-${indice}`} className={`it${linha?.feito ? " ok" : ""}`}>
          <button
            type="button"
            className="mk"
            onClick={() => linha && mudarSemana((s) => definirLinha(s, lista, linha.id, { feito: !linha.feito }))}
          >
            {linha?.feito ? "✓" : "·"}
          </button>
          <input
            className="tx"
            value={linha?.texto ?? ""}
            placeholder={espaçoReservado}
            onChange={(e) => {
              const valor = e.target.value;
              if (linha) mudarSemana((s) => definirLinha(s, lista, linha.id, { texto: valor }), `${lista}-${linha.id}`);
              else mudarSemana((s) => adicionarLinha(s, lista, valor));
            }}
          />
          {linha ? (
            <button
              type="button"
              className="lixo"
              aria-label="Remover"
              onClick={() => mudarSemana((s) => removerLinha(s, lista, linha.id))}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
