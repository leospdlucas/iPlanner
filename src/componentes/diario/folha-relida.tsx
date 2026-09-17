import Link from "next/link";

import { NOMES_ABAS_DIAS, formatarDiaMes, semanaIdDe, slugDoDia } from "@/lib/dominio/datas";
import type { FolhaDoDia } from "@/lib/dominio/diario";

/** Parágrafos separados por linha em branco; dentro deles, a quebra de linha que a pessoa deu. */
export function TextoCorrido({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/\n{2,}/).map((paragrafo, i) => (
        <p key={i}>
          {paragrafo.split("\n").map((linha, j, todas) => (
            <span key={j}>
              {linha}
              {j < todas.length - 1 ? <br /> : null}
            </span>
          ))}
        </p>
      ))}
    </>
  );
}

export function MarcasDoDia({ folha }: { folha: FolhaDoDia }) {
  if (folha.naoFiz.length === 0 && folha.adiados.length === 0) return null;
  return (
    <ul className="marcas">
      {folha.naoFiz.map((item, i) => (
        <li key={`n${i}`}>
          <b className="marca">não fiz</b>
          {item.texto}
          {item.motivo ? <i> — {item.motivo}</i> : null}
        </li>
      ))}
      {folha.adiados.map((texto, i) => (
        <li key={`a${i}`}>
          <b className="marca adiado">adiado</b>
          {texto}
        </li>
      ))}
    </ul>
  );
}

/** Um dia passado a limpo: cabeçalho de caderno, o texto, e o que ficou marcado. */
export function FolhaRelida({ folha }: { folha: FolhaDoDia }) {
  const endereco = `/semana/${semanaIdDe(folha.data)}/${slugDoDia(folha.data)}`;

  return (
    <section className={folha.escrito ? "dia-relido" : "dia-relido vazio"} id={`dia-${folha.data}`}>
      <header>
        <span className="sc">{NOMES_ABAS_DIAS[slugDoDia(folha.data)]}</span>
        <span className="num">{formatarDiaMes(folha.data)}</span>
        {folha.titulo ? <span className="titulo">{folha.titulo}</span> : null}
        <Link className="abrir" href={endereco}>
          abrir o dia ›
        </Link>
      </header>
      {folha.texto ? (
        <div className="corpo">
          <TextoCorrido texto={folha.texto} />
        </div>
      ) : (
        <p className="sem-registro">
          — sem registro —{" "}
          <Link href={endereco} className="escrever">
            escrever ›
          </Link>
        </p>
      )}
      <MarcasDoDia folha={folha} />
    </section>
  );
}
