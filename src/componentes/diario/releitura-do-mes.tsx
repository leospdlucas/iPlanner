"use client";

import { useDiaEmCurso, usePlanner } from "@/ganchos/planner";
import {
  ABREVIACOES_DIAS,
  diasDaSemana,
  formatarDiaMes,
  intervaloCurtoDaSemana,
  mesDaSemana,
  nomeDoMes,
  nomeDoMesComAno,
  semanasDoMes,
  slugDoDia,
} from "@/lib/dominio/datas";
import { exportarTextoDoDiario, nomeDoArquivoDoDiario, releituraDoMes } from "@/lib/dominio/diario";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import type { MesId, SemanaId } from "@/lib/dominio/tipos";
import { baixar } from "@/lib/navegador/baixar";
import { MarcasDoDia, TextoCorrido } from "./folha-relida";
import { EloDeLeitura, SeletorDeLeitura } from "./leituras";

function mesVizinho(mes: MesId, passo: number): MesId {
  const [ano, numero] = mes.split("-").map(Number) as [number, number];
  const d = new Date(ano, numero - 1 + passo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** A leitura "Mês": cada semana é um capítulo, e a avaliação abre o capítulo. */
export function ReleituraDoMes({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const mes = mesDaSemana(semanaId);
  const hoje = useDiaEmCurso() ?? `${mes}-31`;
  const semanas = semanasDoMes(mes);
  const capitulos = releituraDoMes(planner, mes, hoje, blocosDoDia);
  const anterior = mesVizinho(mes, -1);
  const seguinte = mesVizinho(mes, 1);
  const escritos = capitulos.reduce((soma, c) => soma + c.diasEscritos, 0);

  const primeira = semanas[0];
  const ultima = semanas[semanas.length - 1];

  return (
    <div className="pagina-diario">
      <div className="pagehead">
        <div>
          <div className="eyebrow">Diário</div>
          <h1 className="day">{nomeDoMesComAno(mes)}</h1>
        </div>
        <div className="ph-r">
          <div className="eyebrow">
            {primeira && ultima
              ? `${formatarDiaMes(primeira)} – ${formatarDiaMes(diasDaSemana(ultima)[6]!)}`
              : ""}
          </div>
          <div className="date">
            {escritos} <span style={{ color: "var(--ink-3)" }}>dia{escritos === 1 ? "" : "s"}</span>
          </div>
        </div>
      </div>

      <div className="leituras-linha">
        <SeletorDeLeitura atual="mes" />
        <nav className="vizinhos" aria-label="Outros meses">
          <EloDeLeitura href={`/semana/${semanasDoMes(anterior)[0]}/diario#mes`}>
            ‹ {nomeDoMes(anterior)}
          </EloDeLeitura>
          <EloDeLeitura href={`/semana/${semanasDoMes(seguinte)[0]}/diario#mes`}>
            {nomeDoMes(seguinte)} ›
          </EloDeLeitura>
        </nav>
      </div>

      <article className="releitura">
        {capitulos.length === 0 ? <p className="sem-registro">Este mês ainda não começou.</p> : null}

        {capitulos.map((capitulo) => {
          const escritos = capitulo.dias.filter((d) => d.escrito || d.naoFiz.length || d.adiados.length);
          const vazios = capitulo.dias.filter((d) => !d.escrito);
          return (
            <section className="capitulo" key={capitulo.semanaId}>
              <div className="band single">
                <span className="sc">Semana {intervaloCurtoDaSemana(capitulo.semanaId)}</span>
              </div>

              {capitulo.avaliacao ? (
                <blockquote className="epigrafe">
                  <TextoCorrido texto={capitulo.avaliacao} />
                </blockquote>
              ) : null}

              {escritos.map((folha) => (
                <details className="linha-dia" key={folha.data}>
                  <summary>
                    <span className="num">
                      {ABREVIACOES_DIAS[slugDoDia(folha.data)].toLowerCase()} {formatarDiaMes(folha.data)}
                    </span>
                    {folha.titulo ? <b>{folha.titulo}</b> : null}
                    <span className="primeira">
                      {folha.texto.split("\n").find((l) => l.trim()) ??
                        (folha.naoFiz.length ? "só marcações" : "")}
                    </span>
                  </summary>
                  <div className="corpo">
                    {folha.texto ? <TextoCorrido texto={folha.texto} /> : null}
                    <MarcasDoDia folha={folha} />
                  </div>
                </details>
              ))}

              {vazios.length > 0 ? (
                <p className="sem-registro">
                  sem registro:{" "}
                  {vazios.map((d) => ABREVIACOES_DIAS[slugDoDia(d.data)].toLowerCase()).join(", ")}
                </p>
              ) : null}

              <EloDeLeitura className="seguir" href={`/semana/${capitulo.semanaId}/diario#semana`}>
                ler a semana ›
              </EloDeLeitura>
            </section>
          );
        })}
      </article>

      <div className="acoes-diario">
        <div className="linha-botoes">
          <button type="button" className="botao mini" onClick={() => window.print()}>
            Imprimir
          </button>
          <button
            type="button"
            className="botao mini"
            onClick={() =>
              baixar(
                new Blob([exportarTextoDoDiario(planner, { mes }, hoje, blocosDoDia)], {
                  type: "text/plain;charset=utf-8",
                }),
                nomeDoArquivoDoDiario(planner, { mes }),
              )
            }
          >
            Baixar .txt do mês
          </button>
        </div>
      </div>
    </div>
  );
}
