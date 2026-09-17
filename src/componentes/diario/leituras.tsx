"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useReducer, useSyncExternalStore, type ReactNode } from "react";

export type Leitura = "semana" | "mes" | "tudo";

const ROTULOS: Record<Leitura, string> = { semana: "Semana", mes: "Mês", tudo: "Tudo" };

function lerDoEndereco(): Leitura {
  const marca = window.location.hash.replace("#", "");
  return marca === "mes" || marca === "tudo" ? marca : "semana";
}

function ouvir(avisar: () => void): () => void {
  window.addEventListener("hashchange", avisar);
  window.addEventListener("popstate", avisar);
  return () => {
    window.removeEventListener("hashchange", avisar);
    window.removeEventListener("popstate", avisar);
  };
}

/**
 * Qual leitura do Diário está aberta. Mora no fragmento do endereço (#mes,
 * #tudo): vira link, volta com o botão Voltar, não vai ao servidor e não muda a
 * página guardada pelo modo sem rede.
 */
export function useLeitura(): Leitura {
  const caminho = usePathname();
  const [, reler] = useReducer((n: number) => n + 1, 0);

  // Uma navegação do Next para outra semana grava o endereço novo depois de
  // desenhar a página; relê o fragmento logo em seguida.
  useEffect(() => {
    const timer = setTimeout(reler, 0);
    return () => clearTimeout(timer);
  }, [caminho]);

  return useSyncExternalStore(ouvir, lerDoEndereco, () => "semana");
}

/**
 * Link que leva a uma leitura. Para o mesmo endereço, só o fragmento muda, e
 * aí tem de ser um <a> comum — é ele que faz o navegador avisar a troca.
 */
export function EloDeLeitura({
  href,
  className,
  children,
  atual,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  atual?: boolean;
}) {
  const caminho = usePathname();
  const [destino, marca = ""] = href.split("#");
  if (!destino || destino === caminho) {
    return (
      <a href={`#${marca || "semana"}`} className={className} aria-current={atual ? "page" : undefined}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} aria-current={atual ? "page" : undefined}>
      {children}
    </Link>
  );
}

export function SeletorDeLeitura({ atual }: { atual: Leitura }) {
  return (
    <nav className="leituras" aria-label="Como reler">
      {(Object.keys(ROTULOS) as Leitura[]).map((leitura) => (
        <EloDeLeitura key={leitura} href={`#${leitura}`} className="leitura" atual={leitura === atual}>
          {ROTULOS[leitura]}
        </EloDeLeitura>
      ))}
    </nav>
  );
}
