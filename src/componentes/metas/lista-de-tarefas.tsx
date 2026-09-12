"use client";

import { useAplicar, usePlanner } from "@/ganchos/planner";
import { mesDaSemana, nomeDoMesComAno } from "@/lib/dominio/datas";
import { atualizarSemana, pegarSemana } from "@/lib/dominio/planner";
import {
  adicionarTarefa,
  definirCampoDaLinha,
  linhasDeTarefas,
  removerTarefa,
  type LinhaDeTarefa,
} from "@/lib/dominio/tarefas";
import type { SemanaId } from "@/lib/dominio/tipos";

const LINHAS_MINIMAS = 27;

/**
 * "Anotações - Lista de tarefas": O quê? · Como? · Quando? · Com quem?
 *
 * As linhas de cima são os compromissos espelhados — o que na planilha eram as
 * fórmulas =B6…=B11, aqui sem o "0" quando o compromisso está vazio e sem o
 * limite de seis.
 */
export function ListaDeTarefas({ semanaId }: { semanaId: SemanaId }) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const semana = pegarSemana(planner, semanaId);
  const linhas = semana ? linhasDeTarefas(semana) : [];

  const espelhadas = linhas.filter((l) => l.espelhada).length;
  const livres = linhas.length - espelhadas;
  const vazias = Math.max(0, LINHAS_MINIMAS - linhas.length);

  const mudar = (transformar: Parameters<typeof atualizarSemana>[2], fundir?: string) =>
    aplicar((p) => atualizarSemana(p, semanaId, transformar), fundir ? { fundir } : undefined);

  const campo = (linha: LinhaDeTarefa, chave: "como" | "quando" | "comQuem" | "oQue") => (
    <input
      value={linha[chave]}
      readOnly={chave === "oQue" && linha.espelhada}
      placeholder={
        chave === "oQue"
          ? "o quê?"
          : chave === "como"
            ? "como?"
            : chave === "quando"
              ? "quando?"
              : "com quem?"
      }
      onChange={(e) => {
        const valor = e.target.value;
        mudar((s) => definirCampoDaLinha(s, linha.chave, chave, valor), `tar-${linha.chave}-${chave}`);
      }}
      aria-label={chave}
    />
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Anotações - Lista de tarefas</div>
          <div className="tally">
            <span className="k">{espelhadas}</span> compromisso{espelhadas === 1 ? "" : "s"} espelhado
            {espelhadas === 1 ? "" : "s"}
            <span className="sep">·</span>
            <span className="k">{livres}</span> tarefa{livres === 1 ? "" : "s"} livre
            {livres === 1 ? "" : "s"}
          </div>
        </div>
        <div className="ph-r">
          <div className="eyebrow">Mês</div>
          <div className="date" style={{ fontSize: "12px" }}>
            {nomeDoMesComAno(mesDaSemana(semanaId))}
          </div>
        </div>
      </div>

      <div className="tl">
        <div className="cols4">
          <div>
            <span className="sc">O quê?</span>
          </div>
          <div>
            <span className="sc">Como?</span>
          </div>
          <div>
            <span className="sc">Quando?</span>
          </div>
          <div>
            <span className="sc">Com quem?</span>
          </div>
        </div>

        <div className="tlbody">
          {linhas.map((linha) => (
            <div
              key={linha.chave}
              className={["trow", linha.espelhada ? "esp" : "", linha.feito ? "ok" : ""]
                .filter(Boolean)
                .join(" ")}
            >
              <div>
                <button
                  type="button"
                  className="marcar"
                  title="Marcar como feita"
                  onClick={() => mudar((s) => definirCampoDaLinha(s, linha.chave, "feito", !linha.feito))}
                >
                  {linha.feito ? "✓" : "·"}
                </button>
                {linha.espelhada ? <span className="lk">↳</span> : null}
                {campo(linha, "oQue")}
                {!linha.espelhada ? (
                  <button
                    type="button"
                    className="lixo"
                    aria-label="Remover tarefa"
                    onClick={() => mudar((s) => removerTarefa(s, linha.chave))}
                  >
                    ×
                  </button>
                ) : null}
              </div>
              <div>{campo(linha, "como")}</div>
              <div>{campo(linha, "quando")}</div>
              <div>{campo(linha, "comQuem")}</div>
            </div>
          ))}

          {Array.from({ length: vazias }, (_, indice) => (
            <div className="trow" key={`vazia-${indice}`}>
              <div>
                <input
                  placeholder="o quê?"
                  value=""
                  onChange={(e) => mudar((s) => adicionarTarefa(s, e.target.value))}
                  aria-label="Nova tarefa"
                />
              </div>
              <div />
              <div />
              <div />
            </div>
          ))}
        </div>

        <div className="espnote">
          <span className="swatch" aria-hidden="true" />
          <span className="tx">
            linhas espelhadas dos “Compromissos para nos concentrar” — o texto se edita do outro lado
          </span>
        </div>
      </div>
    </>
  );
}
