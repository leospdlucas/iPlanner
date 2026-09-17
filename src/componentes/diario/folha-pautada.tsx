"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

interface Props {
  valor: string;
  aoMudar: (valor: string) => void;
  placeholder: string;
  rotulo: string;
  /** A coluna "Anotações / Diário" da planilha tinha 31 linhas. */
  linhas?: number;
}

/**
 * Papel pautado para escrever.
 *
 * A folha cresce com o texto em vez de rolar por dentro: antes, num registro
 * mais longo que a página, as letras deslizavam por cima de uma pauta parada e
 * saíam das linhas. Agora quem rola é a página, e a pauta anda junto.
 */
export function FolhaPautada({ valor, aoMudar, placeholder, rotulo, linhas = 31 }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const medir = useCallback(() => {
    const campo = ref.current;
    if (!campo) return;
    campo.style.height = "auto";
    campo.style.height = `${campo.scrollHeight}px`;
  }, []);

  useLayoutEffect(medir, [medir, valor]);

  useEffect(() => {
    // A largura muda a quebra das linhas: girar o celular ou mudar o tamanho da
    // letra em Ajustes pede outra medida.
    const campo = ref.current;
    if (!campo || typeof ResizeObserver === "undefined") return;
    let largura = campo.clientWidth;
    const observador = new ResizeObserver(() => {
      if (campo.clientWidth === largura) return;
      largura = campo.clientWidth;
      medir();
    });
    observador.observe(campo);
    return () => observador.disconnect();
  }, [medir]);

  return (
    <div className="sheet folha" style={{ "--linhas": linhas } as React.CSSProperties}>
      <div className="margem" aria-hidden="true" />
      <textarea
        ref={ref}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        placeholder={placeholder}
        aria-label={rotulo}
        spellCheck
      />
      {/* O navegador imprime só a parte visível de um campo: no papel vai o texto. */}
      <div className="so-impressao texto-impresso">{valor}</div>
    </div>
  );
}
