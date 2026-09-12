"use client";

import { useAplicar, usePlanner } from "@/ganchos/planner";
import { intervaloCurtoDaSemana, semanaIdDe } from "@/lib/dominio/datas";
import { atualizarDia, pegarDia } from "@/lib/dominio/planner";
import type { DataISO } from "@/lib/dominio/tipos";

/**
 * A página direita do dia: "Anotações / Diário".
 *
 * Na planilha eram 31 linhas pautadas, e a pessoa usava para registrar o que
 * não deu certo ("lavar louça - não fiz-pq saiu do meu horario"). Aqui é um
 * texto livre sobre a mesma pauta — e os blocos marcados como "não fiz"
 * escrevem a linha deles sozinhos.
 */
export function DiarioDoDia({ data }: { data: DataISO }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const dia = pegarDia(planner, data);
  const blocos = dia?.blocos ?? [];

  const feitos = blocos.filter((b) => b.estado === "feito").length;
  const naoFiz = blocos.filter((b) => b.estado === "nao-feito").length;
  const adiados = blocos.filter((b) => b.estado === "adiado").length;

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Registro do dia</div>
          <div className="tally">
            <span className="k">{feitos}</span> feito{feitos === 1 ? "" : "s"}
            <span className="sep">·</span>
            <span className="k">{naoFiz}</span> não fiz
            {adiados > 0 ? (
              <>
                <span className="sep">·</span>
                <span className="k">{adiados}</span> adiado{adiados === 1 ? "" : "s"}
              </>
            ) : null}
            <span className="sep">·</span>
            <span className="k">{blocos.length}</span> planejados
          </div>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Semana</div>
          <div className="date" style={{ fontSize: "12px" }}>
            {intervaloCurtoDaSemana(semanaIdDe(data))}
          </div>
        </div>
      </div>

      <div className="bandrow" style={{ gridTemplateColumns: "1fr" }}>
        <div className="band single">
          <span className="sc centro">Anotações / Diário</span>
        </div>
      </div>

      <div className="sheet">
        <div className="margem" aria-hidden="true" />
        <textarea
          value={dia?.diario ?? ""}
          onChange={(evento) =>
            aplicar(
              (p) => atualizarDia(p, data, (d) => ({ ...d, diario: evento.target.value })),
              { fundir: `diario:${data}` },
            )
          }
          placeholder="como foi o dia, o que ficou para depois…"
          aria-label="Anotações e diário do dia"
          spellCheck
        />
      </div>
    </>
  );
}
