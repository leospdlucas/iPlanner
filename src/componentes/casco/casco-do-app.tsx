"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { DialogoDeAjustes } from "@/componentes/ajustes/dialogo-de-ajustes";
import { Sincronizador } from "@/componentes/sistema/sincronizador";
import {
  ABREVIACOES_DIAS,
  SLUGS_DIAS,
  dataDoSlug,
  diaEmCurso,
  intervaloDaSemana,
  semanaIdDe,
  slugDoDia,
  somarSemanas,
} from "@/lib/dominio/datas";
import { useDiaEmCurso } from "@/ganchos/planner";
import { semanaParaReler } from "@/lib/dominio/diario";
import type { SemanaId } from "@/lib/dominio/tipos";
import { usePlannerStore } from "@/lib/estado/planner-store";

export type Vista = "diario" | "alternativo" | "notas";

interface Props {
  semanaId: SemanaId;
  /** "metas", o slug do dia, "panorama" ou "diario". */
  aba: string;
  esquerda: ReactNode;
  direita?: ReactNode;
  /** Só as páginas de dia têm as três vistas do celular. */
  vista?: Vista;
  aoTrocarVista?: (vista: Vista) => void;
}

function horaCurta(quando: number): string {
  return new Date(quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * A moldura do app: capa escura, espelho de duas páginas e as divisórias.
 *
 * As abas da planilha viraram divisórias de caderno na borda direita (e uma
 * régua rolável no celular). A ordem é a mesma do arquivo: Metas, Segunda a
 * Domingo — e o Panorama e o Diário, que a planilha não tinha, entram por último.
 */
// As chaves continuam as de antes (o CSS depende delas); só o rótulo muda.
// "Diário" sozinho era a coluna Planejamento Diário e colidia com o diário do dia.
const ROTULOS_DE_VISTA: Record<Vista, string> = {
  diario: "Plano",
  alternativo: "Plano B",
  notas: "Diário",
};

export function CascoDoApp({ semanaId, aba, esquerda, direita, vista, aoTrocarVista }: Props) {
  const router = useRouter();
  const [ajustesAbertos, definirAjustesAbertos] = useState(false);
  const regua = useRef<HTMLElement>(null);

  const planner = usePlannerStore((estado) => estado.planner);
  const salvando = usePlannerStore((estado) => estado.salvando);
  const salvoEm = usePlannerStore((estado) => estado.salvoEm);
  const sincronia = usePlannerStore((estado) => estado.sincronia);
  const desfazer = usePlannerStore((estado) => estado.desfazer);
  const refazer = usePlannerStore((estado) => estado.refazer);

  const hoje = useDiaEmCurso();
  const paraReler = hoje ? semanaParaReler(planner, hoje) : null;

  useEffect(() => {
    const raiz = document.documentElement;
    if (planner.ajustes.tema === "sistema") delete raiz.dataset.tema;
    else raiz.dataset.tema = planner.ajustes.tema;
  }, [planner.ajustes.tema]);

  // No celular a régua de abas rola: a do dia aberto tem de nascer visível.
  useEffect(() => {
    const ativa = regua.current?.querySelector(".mtab.is-active");
    ativa?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [aba]);

  useEffect(() => {
    // zoom (e não font-size) porque a grade do dia é medida em pixels: assim a
    // linha do horário, o bloco e a letra crescem na mesma proporção.
    const escala = planner.ajustes.escala ?? 1;
    document.documentElement.style.setProperty("zoom", String(escala));
    return () => {
      document.documentElement.style.removeProperty("zoom");
    };
  }, [planner.ajustes.escala]);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      const digitando =
        alvo?.tagName === "INPUT" || alvo?.tagName === "TEXTAREA" || alvo?.isContentEditable;

      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "z") {
        evento.preventDefault();
        if (evento.shiftKey) refazer();
        else desfazer();
        return;
      }
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "y") {
        evento.preventDefault();
        refazer();
        return;
      }
      if (digitando || evento.ctrlKey || evento.metaKey || evento.altKey) return;

      const indiceAtual = SLUGS_DIAS.indexOf(aba as (typeof SLUGS_DIAS)[number]);
      if (evento.key === "[" && indiceAtual > 0) {
        router.push(`/semana/${semanaId}/${SLUGS_DIAS[indiceAtual - 1]}`);
      } else if (evento.key === "]" && indiceAtual >= 0 && indiceAtual < SLUGS_DIAS.length - 1) {
        router.push(`/semana/${semanaId}/${SLUGS_DIAS[indiceAtual + 1]}`);
      } else if (evento.key.toLowerCase() === "h") {
        // Na hora da tecla, não na hora do desenho: às 04h o dia vira.
        const agora = diaEmCurso();
        router.push(`/semana/${semanaIdDe(agora)}/${slugDoDia(agora)}`);
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aba, desfazer, refazer, router, semanaId]);

  const abas: {
    chave: string;
    rotulo: string;
    numero: string;
    largo: boolean;
    hoje: boolean;
    href?: string;
    fita?: boolean;
  }[] = [
    { chave: "metas", rotulo: "Metas", numero: "", largo: true, hoje: false },
    ...SLUGS_DIAS.map((slug) => {
      const data = dataDoSlug(semanaId, slug);
      return {
        chave: slug,
        rotulo: ABREVIACOES_DIAS[slug],
        numero: data.slice(8, 10),
        largo: false,
        hoje: data === hoje,
      };
    }),
    { chave: "panorama", rotulo: "Panorama", numero: "", largo: true, hoje: false },
    {
      chave: "diario",
      rotulo: "Diário",
      numero: "",
      largo: true,
      hoje: false,
      // Com a fita, a divisória leva direto à semana que espera releitura.
      ...(paraReler && aba !== "diario" ? { href: `/semana/${paraReler}/diario#semana`, fita: true } : {}),
    },
  ];

  const nome = planner.perfil.nome.trim();

  return (
    <div className="app" data-vista={aoTrocarVista ? vista : undefined}>
      <header className="appbar">
        <button
          type="button"
          className="brand"
          onClick={() => {
            const agora = diaEmCurso();
            router.push(`/semana/${semanaIdDe(agora)}/${slugDoDia(agora)}`);
          }}
          title="Ir para hoje"
        >
          <i>i</i>Planner
        </button>
        <span className="brand-rule" aria-hidden="true" />
        {nome ? <div className="planner">{nome}</div> : null}
        <div className="spacer" />
        <nav className="weeknav" aria-label="Navegação de semanas">
          <Link
            className="navbtn"
            href={`/semana/${somarSemanas(semanaId, -1)}/${aba}`}
            aria-label="Semana anterior"
          >
            ‹
          </Link>
          <span className="weekrange">{intervaloDaSemana(semanaId)}</span>
          <Link
            className="navbtn"
            href={`/semana/${somarSemanas(semanaId, 1)}/${aba}`}
            aria-label="Próxima semana"
          >
            ›
          </Link>
          <Link className="hoje" href={hoje ? `/semana/${semanaIdDe(hoje)}/${slugDoDia(hoje)}` : "/"}>
            Hoje
          </Link>
        </nav>
        <div className="spacer" />
        <button type="button" className="acao-barra" onClick={() => definirAjustesAbertos(true)}>
          Ajustes
        </button>
        {sincronia.chave ? (
          <div className={`sinc sinc--${sincronia.estado}`} title={sincronia.detalhe ?? "Sincronismo entre aparelhos"}>
            <span className="dot" aria-hidden="true" />
            <span className="lab">
              {sincronia.estado === "sincronizando"
                ? "sincronizando"
                : sincronia.estado === "sem-rede"
                  ? "sem rede"
                  : sincronia.estado === "erro"
                    ? "sincronia parada"
                    : "sincronizado"}
            </span>
          </div>
        ) : null}
        <div className={salvando ? "saved gravando" : "saved"}>
          <span className="dot" aria-hidden="true" />
          <span className="lab">{salvando ? "salvando" : "salvo"}</span>
          {salvoEm && !salvando ? <span className="t">{horaCurta(salvoEm)}</span> : null}
        </div>
      </header>

      <nav className="mtabs" aria-label="Abas da semana" ref={regua}>
        {abas.map((item) => (
          <Link
            key={item.chave}
            className={`mtab${item.chave === aba ? " is-active" : ""}${item.fita ? " tem-fita" : ""}`}
            href={item.href ?? `/semana/${semanaId}/${item.chave}`}
            title={item.fita ? "Há uma semana pronta para reler" : undefined}
          >
            <span className="d">{item.rotulo}</span>
            <span className="n">{item.numero || "·"}</span>
          </Link>
        ))}
      </nav>

      {aoTrocarVista ? (
        <div className="seg" role="tablist" aria-label="O que mostrar">
          {(Object.keys(ROTULOS_DE_VISTA) as Vista[]).map((chave) => (
            <button
              key={chave}
              type="button"
              role="tab"
              aria-selected={vista === chave}
              onClick={() => aoTrocarVista(chave)}
            >
              {ROTULOS_DE_VISTA[chave]}
            </button>
          ))}
        </div>
      ) : null}

      <div className={direita ? "spread" : "spread solo"}>
        <section className={direita ? "page page--left" : "page page--solo page--rolavel"}>
          {direita ? <div className="ribbon" aria-hidden="true" /> : null}
          {esquerda}
        </section>

        {direita ? <div className="spine" aria-hidden="true" /> : null}
        {direita ? <section className="page page--right">{direita}</section> : null}

        <nav className="rail" aria-label="Divisórias da semana">
          {abas.map((item) => (
            <Link
              key={item.chave}
              className={[
                "tab",
                item.largo ? "is-wide" : "",
                item.chave === aba ? "is-active" : "",
                item.hoje ? "is-hoje" : "",
                item.fita ? "tem-fita" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              href={item.href ?? `/semana/${semanaId}/${item.chave}`}
              title={item.fita ? "Há uma semana pronta para reler" : undefined}
            >
              <span className="d">{item.rotulo}</span>
              {item.numero ? <span className="n">{item.numero}</span> : null}
            </Link>
          ))}
        </nav>
      </div>

      <Sincronizador />

      <DialogoDeAjustes
        aberto={ajustesAbertos}
        aoFechar={() => definirAjustesAbertos(false)}
        semanaId={semanaId}
      />
    </div>
  );
}
