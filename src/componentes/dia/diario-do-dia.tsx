"use client";

import { FolhaPautada } from "@/componentes/diario/folha-pautada";
import { useAplicar, usePlanner } from "@/ganchos/planner";
import { formatarDiaMes, intervaloCurtoDaSemana, nomeDoDiaDaSemana, semanaIdDe } from "@/lib/dominio/datas";
import { atualizarDia, pegarDia } from "@/lib/dominio/planner";
import { blocosDoDia } from "@/lib/dominio/recorrencias";
import type { DataISO } from "@/lib/dominio/tipos";
import { TituloDoDia } from "./titulo-do-dia";

/**
 * A página direita do dia: "Anotações / Diário".
 *
 * Na planilha eram 31 linhas pautadas, e a pessoa usava para registrar o que
 * não deu certo ("lavar louça - não fiz-pq saiu do meu horario"). Aqui é o
 * diário do dia inteiro, sobre a mesma pauta — e os blocos marcados como
 * "não fiz" escrevem a linha deles sozinhos. É daqui que a divisória Diário
 * tira a releitura da semana, do mês e de tudo.
 */
export function DiarioDoDia({ data }: { data: DataISO }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const dia = pegarDia(planner, data);
  const blocos = blocosDoDia(planner, data);

  const feitos = blocos.filter((b) => b.estado === "feito").length;
  const naoFiz = blocos.filter((b) => b.estado === "nao-feito").length;
  const adiados = blocos.filter((b) => b.estado === "adiado").length;

  return (
    <>
      {/* No celular a página da grade some nesta vista: o dia e o título vêm para cá. */}
      <div className="so-celular cabeca-do-diario">
        <div className="eyebrow">
          {nomeDoDiaDaSemana(data)} · <span className="num">{formatarDiaMes(data)}</span>
        </div>
        <TituloDoDia data={data} />
      </div>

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

      <FolhaPautada
        valor={dia?.diario ?? ""}
        aoMudar={(valor) =>
          aplicar((p) => atualizarDia(p, data, (d) => ({ ...d, diario: valor })), {
            fundir: `diario:${data}`,
          })
        }
        placeholder="como foi o dia, o que ficou para depois…"
        rotulo="Anotações e diário do dia"
      />
    </>
  );
}
