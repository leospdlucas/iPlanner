"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Vista } from "@/componentes/casco/casco-do-app";
import { useAplicar, useFaixas, usePlanner } from "@/ganchos/planner";
import {
  apagarBloco,
  blocoNoMinuto,
  definirTextoDoBloco,
  definirTintaDoBloco,
  inserirBloco,
  limparBlocosVazios,
  moverBloco,
  redimensionarBloco,
} from "@/lib/dominio/blocos";
import {
  SLUGS_DIAS,
  dataDoSlug,
  diaEmCurso,
  formatarDataBR,
  nomeDoDiaDaSemana,
  nomeDoMes,
  mesDaData,
  semanaIdDe,
  ABREVIACOES_DIAS,
} from "@/lib/dominio/datas";
import {
  MINUTOS_POR_DIA,
  VIRADA_DO_DIA,
  indiceDeFim,
  indiceDeInicio,
  quantidadeDeFaixas,
  rotuloDeIntervalo,
} from "@/lib/dominio/horarios";
import {
  aplicarRotina,
  atualizarDia,
  copiarDia,
  limparDia,
  marcarEstadoDoBloco,
  salvarDiaComoRotina,
} from "@/lib/dominio/planner";
import { atualizarDiaEfetivo, diaEfetivo, voltarAoPadrao } from "@/lib/dominio/recorrencias";
import type { Bloco, DataISO, Dia, EstadoBloco, Faixa, Tinta } from "@/lib/dominio/tipos";
import { usePlannerStore } from "@/lib/estado/planner-store";
import { DialogoDeRepeticao } from "./dialogo-de-repeticao";
import { TituloDoDia } from "./titulo-do-dia";

const TINTAS: { chave: Tinta; classe: string; rotulo: string }[] = [
  { chave: "trabalho", classe: "azul", rotulo: "Trabalho" },
  { chave: "estudo", classe: "sepia", rotulo: "Estudo" },
  { chave: "igreja", classe: "oliva", rotulo: "Igreja" },
  { chave: "casa", classe: "verde", rotulo: "Casa" },
  { chave: "saude", classe: "tijolo", rotulo: "Saúde" },
  { chave: "lazer", classe: "grafite", rotulo: "Lazer" },
];

function classeDaTinta(tinta: Tinta | undefined): string {
  return TINTAS.find((t) => t.chave === tinta)?.classe ?? "grafite";
}

/** Bloco grande e texto curto pedem letra grande — como o "TRABALHO" 22pt da planilha. */
function classeDeTamanho(quantidade: number, texto: string): string {
  if (quantidade >= 5 && texto.length <= 26) return "big";
  if (quantidade >= 3 && texto.length <= 46) return "mid";
  if (quantidade === 1 && texto.length > 34) return "peq";
  return "";
}

interface Previa {
  id: string;
  faixa: Faixa;
  inicio: number;
  fim: number;
}

type Gesto =
  | { tipo: "criar"; faixa: Faixa; a: number }
  | { tipo: "mover"; id: string; deslocamento: number }
  | { tipo: "redim"; id: string; borda: "inicio" | "fim" }
  | null;

let jaRolouNoCelular = false;

interface Props {
  data: DataISO;
  /** No celular, só uma coluna aparece por vez; é ela que recebe o toque. */
  vista: Vista;
}

export function PlanejamentoDoDia({ data, vista }: Props) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const desfazer = usePlannerStore((estado) => estado.desfazer);
  const faixas = useFaixas();
  // O dia como a pessoa o vê: blocos gravados mais os compromissos que se repetem.
  const efetivo = useMemo(() => diaEfetivo(planner, data), [planner, data]);
  const dia = efetivo.dia;
  const blocos = dia.blocos;

  /** Toda edição de bloco passa pelo dia efetivo: numa ocorrência, grava só este dia. */
  const editarDia = useCallback(
    (transformar: (dia: Dia) => Dia, opcoes?: Parameters<typeof aplicar>[1]) =>
      aplicar((p) => atualizarDiaEfetivo(p, data, transformar), opcoes),
    [aplicar, data],
  );

  const gradeRef = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto>(null);
  const [repetindo, definirRepetindo] = useState<Bloco | null>(null);
  const [aviso, definirAviso] = useState<string | null>(null);
  const [selecionado, definirSelecionado] = useState<string | null>(null);
  const [editando, definirEditando] = useState<string | null>(null);
  const [criando, definirCriando] = useState<{ faixa: Faixa; a: number; b: number } | null>(null);
  // O que a pessoa está escrevendo antes de virar bloco. Enquanto é rascunho,
  // nada foi gravado: clicar fora sem escrever não deixa rastro na grade.
  const [rascunho, definirRascunho] = useState<{
    faixa: Faixa;
    primeiro: number;
    ultimo: number;
    texto: string;
  } | null>(null);
  const [previa, definirPrevia] = useState<Previa | null>(null);
  const [motivoDe, definirMotivoDe] = useState<Bloco | null>(null);
  const [agora, definirAgora] = useState<{ minutos: number; dia: DataISO } | null>(null);

  // "Hoje" e a hora saem do mesmo instante: logo depois das 04h, a linha não pode
  // aparecer no fim da grade do dia que acabou de terminar.
  const ehHoje = agora !== null && data === agora.dia;

  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => definirAviso(null), 6000);
    return () => clearTimeout(timer);
  }, [aviso]);

  // O relógio entra depois da primeira pintura: no servidor não existe "agora",
  // e ler a hora durante o render brigaria com a hidratação.
  useEffect(() => {
    const atualizar = () => {
      const d = new Date();
      definirAgora({ minutos: d.getHours() * 60 + d.getMinutes(), dia: diaEmCurso(d) });
    };
    const primeira = setTimeout(atualizar, 0);
    const timer = setInterval(atualizar, 30_000);
    return () => {
      clearTimeout(primeira);
      clearInterval(timer);
    };
  }, []);

  const estreito = useCallback(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches,
    [],
  );

  const indiceDoY = useCallback(
    (clientY: number): number | null => {
      const el = gradeRef.current;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const altura = r.height / faixas.length;
      const bruto = Math.floor((clientY - r.top) / altura);
      return Math.max(0, Math.min(faixas.length - 1, bruto));
    },
    [faixas.length],
  );

  const faixaDoX = useCallback(
    (clientX: number): Faixa | null => {
      const el = gradeRef.current;
      if (!el) return null;
      if (estreito()) return vista === "alternativo" ? "alternativo" : "diario";
      const r = el.getBoundingClientRect();
      const tempos = el.querySelector(".times") as HTMLElement | null;
      const larguraTempo = tempos?.offsetWidth ?? 54;
      const x = clientX - r.left;
      if (x < larguraTempo) return null;
      const meio = larguraTempo + (r.width - larguraTempo) / 2;
      return x < meio ? "diario" : "alternativo";
    },
    [estreito, vista],
  );

  /**
   * Blocos sem texto não significam nada — e versões antigas do app deixavam
   * alguns. Entra no histórico: tirar um bloco da tela sem poder desfazer seria
   * perder o que a pessoa tinha escrito antes de esvaziar.
   */
  const limparVazios = useCallback(() => {
    if (!blocos.some((b) => !b.texto.trim())) return;
    aplicar((p) => atualizarDia(p, data, (d) => limparBlocosVazios(d)));
  }, [aplicar, blocos, data]);

  const confirmarRascunho = () => {
    const atual = rascunho;
    definirRascunho(null);
    if (!atual) return;

    const texto = atual.texto.trim();
    if (!texto) return; // clicou, não escreveu: nada acontece

    const inicio = faixas[atual.primeiro]?.inicio;
    const fim = faixas[atual.ultimo]?.fim;
    if (inicio === undefined || fim === undefined) return;

    let criado: string | null = null;
    editarDia((d) => {
      const resultado = inserirBloco(d, { faixa: atual.faixa, inicio, fim, texto }, faixas);
      if (!resultado) return d;
      criado = resultado.bloco.id;
      return resultado.dia;
    });
    if (criado) definirSelecionado(criado);
  };

  /** Apagar um bloco. Numa ocorrência, pula só este dia — e avisa, com como voltar. */
  const apagar = useCallback(
    (bloco: Bloco) => {
      editarDia((d) => apagarBloco(d, bloco.id));
      definirSelecionado(null);
      if (bloco.recorrenciaId) definirAviso(`“${bloco.texto}” não acontece neste dia`);
    },
    [editarDia],
  );

  const aoPressionar = (evento: React.PointerEvent<HTMLDivElement>) => {
    if (evento.button !== 0) return;
    const alvo = evento.target as HTMLElement;
    if (alvo.tagName === "TEXTAREA") return;
    // A barra de ações fica dentro da grade para acompanhar o bloco; sem isto,
    // clicar nela contaria como clique no papel — largando a seleção e ainda
    // começando a desenhar um bloco novo por baixo.
    if (alvo.closest(".toolbar")) return;

    const indice = indiceDoY(evento.clientY);
    if (indice === null) return;
    limparVazios();

    const elementoAlca = alvo.closest("[data-alca]") as HTMLElement | null;
    const elementoBloco = alvo.closest("[data-bloco]") as HTMLElement | null;

    if (elementoAlca && elementoBloco?.dataset.bloco) {
      gesto.current = {
        tipo: "redim",
        id: elementoBloco.dataset.bloco,
        borda: elementoAlca.dataset.alca === "topo" ? "inicio" : "fim",
      };
    } else if (elementoBloco?.dataset.bloco) {
      const bloco = blocos.find((b) => b.id === elementoBloco.dataset.bloco);
      if (!bloco) return;
      definirSelecionado(bloco.id);
      if (editando === bloco.id) return;
      gesto.current = {
        tipo: "mover",
        id: bloco.id,
        deslocamento: indice - indiceDeInicio(faixas, bloco.inicio),
      };
    } else {
      const faixa = faixaDoX(evento.clientX);
      if (!faixa) return;
      definirSelecionado(null);
      definirEditando(null);
      gesto.current = { tipo: "criar", faixa, a: indice };
      definirCriando({ faixa, a: indice, b: indice });
    }

    evento.currentTarget.setPointerCapture(evento.pointerId);
  };

  const aoArrastar = (evento: React.PointerEvent<HTMLDivElement>) => {
    const atual = gesto.current;
    if (!atual) return;
    const indice = indiceDoY(evento.clientY);
    if (indice === null) return;

    if (atual.tipo === "criar") {
      definirCriando({ faixa: atual.faixa, a: atual.a, b: indice });
      return;
    }

    const bloco = blocos.find((b) => b.id === atual.id);
    if (!bloco) return;

    if (atual.tipo === "mover") {
      const destino = faixaDoX(evento.clientX) ?? bloco.faixa;
      const duracao = quantidadeDeFaixas(faixas, bloco.inicio, bloco.fim);
      const primeiro = Math.max(
        0,
        Math.min(faixas.length - duracao, indice - atual.deslocamento),
      );
      const ultimo = Math.min(faixas.length - 1, primeiro + duracao - 1);
      definirPrevia({
        id: bloco.id,
        faixa: destino,
        inicio: faixas[primeiro]!.inicio,
        fim: faixas[ultimo]!.fim,
      });
      return;
    }

    if (atual.borda === "fim") {
      const primeiro = indiceDeInicio(faixas, bloco.inicio);
      const ultimo = Math.max(primeiro, indice);
      definirPrevia({ id: bloco.id, faixa: bloco.faixa, inicio: bloco.inicio, fim: faixas[ultimo]!.fim });
    } else {
      const ultimo = indiceDeFim(faixas, bloco.fim);
      const primeiro = Math.min(ultimo, indice);
      definirPrevia({ id: bloco.id, faixa: bloco.faixa, inicio: faixas[primeiro]!.inicio, fim: bloco.fim });
    }
  };

  const aoSoltar = () => {
    const atual = gesto.current;
    gesto.current = null;

    if (atual?.tipo === "criar" && criando) {
      const primeiro = Math.min(criando.a, criando.b);
      const ultimo = Math.max(criando.a, criando.b);
      definirCriando(null);
      // Abre o rascunho no lugar escolhido; o bloco só nasce se houver texto.
      definirRascunho({ faixa: criando.faixa, primeiro, ultimo, texto: "" });
      return;
    }

    if (previa) {
      const alvo = previa;
      editarDia((d) =>
        atual?.tipo === "mover"
          ? moverBloco(d, alvo.id, { faixa: alvo.faixa, inicio: alvo.inicio }, faixas)
          : redimensionarBloco(d, alvo.id, { inicio: alvo.inicio, fim: alvo.fim }, faixas),
      );
      definirPrevia(null);
    }
  };

  /**
   * O navegador cancelou o gesto (no celular, porque o dedo estava rolando a
   * página). Nada de abrir rascunho no lugar onde o dedo encostou.
   */
  const aoCancelar = () => {
    gesto.current = null;
    definirCriando(null);
    definirPrevia(null);
  };

  /* ------------------------------------------------------------- teclado */
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (alvo?.tagName === "TEXTAREA" || alvo?.tagName === "INPUT") return;
      // Com um diálogo aberto, as setas são dele (os dias da semana são botões):
      // sem isto, elas moviam o bloco que ficou atrás.
      if (alvo?.closest("dialog") || repetindo || motivoDe) return;
      if (!selecionado) return;
      const bloco = blocos.find((b) => b.id === selecionado);
      if (!bloco) return;

      const primeiro = indiceDeInicio(faixas, bloco.inicio);
      const ultimo = indiceDeFim(faixas, bloco.fim);

      if (evento.key === "Escape") {
        definirSelecionado(null);
        return;
      }
      if (evento.key === "Enter") {
        evento.preventDefault();
        definirEditando(bloco.id);
        return;
      }
      if (evento.key === "Delete" || evento.key === "Backspace") {
        evento.preventDefault();
        apagar(bloco);
        return;
      }
      if (evento.key === "ArrowUp" || evento.key === "ArrowDown") {
        evento.preventDefault();
        const passo = evento.key === "ArrowUp" ? -1 : 1;
        if (evento.shiftKey) {
          const novo = Math.max(primeiro, Math.min(faixas.length - 1, ultimo + passo));
          editarDia((d) => redimensionarBloco(d, bloco.id, { fim: faixas[novo]!.fim }, faixas));
        } else {
          const novo = Math.max(0, Math.min(faixas.length - 1, primeiro + passo));
          editarDia((d) => moverBloco(d, bloco.id, { inicio: faixas[novo]!.inicio }, faixas));
        }
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [apagar, blocos, editarDia, faixas, motivoDe, repetindo, selecionado]);

  /* -------------------------------------------------------------- ações */
  const marcar = (bloco: Bloco, estado: EstadoBloco | null, motivo?: string) => {
    aplicar((p) => marcarEstadoDoBloco(p, data, bloco.id, estado, motivo));
  };

  const renderizarBloco = (bloco: Bloco) => {
    const ajustado = previa?.id === bloco.id ? { ...bloco, ...previa } : bloco;
    const primeiro = indiceDeInicio(faixas, ajustado.inicio);
    const quantidade = quantidadeDeFaixas(faixas, ajustado.inicio, ajustado.fim);
    const emEdicao = editando === bloco.id;

    const classes = [
      "blk",
      classeDaTinta(bloco.tinta),
      classeDeTamanho(quantidade, bloco.texto),
      bloco.estado === "feito" ? "feito" : "",
      bloco.estado === "nao-feito" ? "naofiz" : "",
      bloco.estado === "adiado" ? "adiado" : "",
      selecionado === bloco.id ? "sel" : "",
      previa?.id === bloco.id ? "arrastando" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div
        key={bloco.id}
        className={classes}
        data-bloco={bloco.id}
        style={{ "--i": primeiro, "--n": quantidade } as React.CSSProperties}
        title={`${rotuloDeIntervalo(ajustado.inicio, ajustado.fim)} — dois cliques para editar`}
      >
        {selecionado === bloco.id && !emEdicao ? (
          <span className="span">
            {bloco.recorrenciaId ? "↻ " : ""}
            {rotuloDeIntervalo(ajustado.inicio, ajustado.fim)}
          </span>
        ) : null}
        {bloco.faixa === "alternativo" && quantidade > 1 && !emEdicao && selecionado !== bloco.id ? (
          <span className="altmark">Plano B</span>
        ) : null}
        {bloco.recorrenciaId && !emEdicao ? (
          <span className="rec" aria-label="se repete" title={bloco.sobrescreve ? "se repete — mudado só neste dia" : "se repete"}>
            ↻
          </span>
        ) : null}

        {emEdicao ? (
          <textarea
            autoFocus
            value={bloco.texto}
            onChange={(e) =>
              editarDia((d) => definirTextoDoBloco(d, bloco.id, e.target.value), { fundir: `texto:${bloco.id}` })
            }
            onBlur={() => {
              definirEditando(null);
              // Apagar primeiro, e com histórico: a limpeza dos vazios não entra
              // no desfazer, e apagava o bloco antes que ele pudesse voltar.
              if (!bloco.texto.trim()) apagar(bloco);
              else limparVazios();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.blur();
              }
              if (e.key === "Escape") e.currentTarget.blur();
            }}
            placeholder="o que vai aqui?"
          />
        ) : (
          <>
            {bloco.estado === "feito" ? <span className="check">✓</span> : null}
            <span className="txt">{bloco.texto}</span>
            {bloco.estado === "nao-feito" ? (
              <span className="motivo">
                <b className="marca">não fiz</b>
                {bloco.motivo ?? ""}
              </span>
            ) : null}
          </>
        )}

        {selecionado === bloco.id && !emEdicao ? (
          <>
            <span className="handle top" data-alca="topo" />
            <span className="handle bot" data-alca="base" />
          </>
        ) : null}
      </div>
    );
  };

  const blocoSelecionado = blocos.find((b) => b.id === selecionado) ?? null;
  const posicaoDaBarra = (() => {
    if (!blocoSelecionado) return undefined;
    const ultimo = indiceDeFim(faixas, blocoSelecionado.fim);
    const esquerda =
      blocoSelecionado.faixa === "diario"
        ? "calc(var(--timew) + 8px)"
        : "calc(var(--timew) + (100% - var(--timew)) / 2 + 8px)";
    return { top: `calc(var(--row) * ${ultimo + 1} + 5px)`, left: esquerda } as React.CSSProperties;
  })();

  const semanaId = semanaIdDe(data);
  const blocosDiario = blocos.filter((b) => (previa?.id === b.id ? previa.faixa : b.faixa) === "diario");
  const blocosAlternativo = blocos.filter(
    (b) => (previa?.id === b.id ? previa.faixa : b.faixa) === "alternativo",
  );

  const indiceDoAgora =
    agora === null || !ehHoje
      ? null
      : (() => {
          // Da meia-noite às 04h o relógio volta a zero, mas o dia do planner
          // segue contando (a faixa "1h" é 1500–1560).
          const minuto = agora.minutos < VIRADA_DO_DIA ? agora.minutos + MINUTOS_POR_DIA : agora.minutos;
          const indice = faixas.findIndex((f) => minuto >= f.inicio && minuto < f.fim);
          if (indice < 0) return null;
          const faixa = faixas[indice]!;
          return indice + (minuto - faixa.inicio) / (faixa.fim - faixa.inicio);
        })();

  // O dia tem 24 horas e nem sempre cabe na tela: ao abrir, a grade chega
  // onde interessa — o agora, se é hoje; senão o primeiro bloco, ou as 7h.
  const rolouPara = useRef<DataISO | null>(null);
  useEffect(() => {
    if (agora === null || rolouPara.current === data) return;
    const grade = gradeRef.current;
    if (!grade) return;
    rolouPara.current = data;

    const setes = faixas.findIndex((f) => f.inicio === 7 * 60);
    const primeiroBloco = blocos.length
      ? Math.min(...blocos.map((b) => indiceDeInicio(faixas, b.inicio)))
      : Number.POSITIVE_INFINITY;
    const alvo = indiceDoAgora !== null ? indiceDoAgora - 2 : Math.min(primeiroBloco, setes < 0 ? 0 : setes) - 1;
    if (alvo <= 1) return;

    const caixa = grade.getBoundingClientRect();
    const altura = caixa.height / faixas.length;
    if (estreito()) {
      // No celular a página inteira rola (e leva as abas junto): só na primeira
      // vez que o dia de hoje abre nesta sessão.
      if (indiceDoAgora === null || jaRolouNoCelular) return;
      jaRolouNoCelular = true;
      window.scrollTo({ top: window.scrollY + caixa.top + alvo * altura - window.innerHeight * 0.3 });
      return;
    }
    const pagina = grade.closest(".page") as HTMLElement | null;
    if (!pagina || pagina.scrollHeight <= pagina.clientHeight) return;
    const topoDaPagina = pagina.getBoundingClientRect().top;
    pagina.scrollTo({ top: pagina.scrollTop + caixa.top - topoDaPagina + alvo * altura - 8 });
  }, [agora, blocos, data, estreito, faixas, indiceDoAgora]);

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow">
            Mês: <b>{nomeDoMes(mesDaData(data))}</b>
          </div>
          <h1 className="day">{nomeDoDiaDaSemana(data)}</h1>
          <TituloDoDia data={data} />
        </div>
        <div className="ph-r">
          <div className="eyebrow">Dia:</div>
          <div className="date">{formatarDataBR(data)}</div>
        </div>
      </div>

      <div className="bandrow">
        <div className="band empty" />
        <div className="band band-dia">
          <span className="sc">Planejamento Diário</span>
        </div>
        <div className="band band-alt">
          <span className="sc">Planejamento Alternativo</span>
        </div>
      </div>

      <div
        className="grid"
        style={{ "--faixas": faixas.length } as React.CSSProperties}
        ref={gradeRef}
        onPointerDown={aoPressionar}
        onPointerMove={aoArrastar}
        onPointerUp={aoSoltar}
        onPointerCancel={aoCancelar}
        onDoubleClick={(evento) => {
          // Enquanto a grade captura o ponteiro (para o arraste), o navegador
          // entrega o duplo clique à grade e não ao bloco — o alvo do evento é
          // inútil aqui. Então descobrimos pelo lugar: qual faixa, qual coluna.
          const indice = indiceDoY(evento.clientY);
          const faixa = faixaDoX(evento.clientX);
          const minuto = indice === null ? undefined : faixas[indice]?.inicio;
          if (!faixa || minuto === undefined) return;
          const bloco = blocoNoMinuto(dia, faixa, minuto);
          if (!bloco) return;
          definirSelecionado(bloco.id);
          definirEditando(bloco.id);
        }}
      >
        <div className="lane lane--d" />
        <div className="lane lane--a" />

        <div className="hourlines" aria-hidden="true">
          {faixas.map((faixa, indice) =>
            faixa.cheia ? (
              <i key={faixa.inicio} style={{ "--i": indice } as React.CSSProperties} />
            ) : null,
          )}
        </div>

        <div className="times">
          {faixas.map((faixa) => (
            <div key={faixa.inicio} className={faixa.cheia ? "t hour" : "t half"}>
              {faixa.rotulo}
            </div>
          ))}
        </div>

        <div className="lane lane--d limpa">
          {blocosDiario.map(renderizarBloco)}
          {criando?.faixa === "diario" ? <Fantasma criando={criando} faixas={faixas} /> : null}
          {rascunho?.faixa === "diario" ? (
            <EditorDeRascunho
              rascunho={rascunho}
              aoEscrever={(texto) => definirRascunho({ ...rascunho, texto })}
              aoConfirmar={confirmarRascunho}
              aoCancelar={() => definirRascunho(null)}
            />
          ) : null}
        </div>
        <div className="lane lane--a limpa">
          {blocosAlternativo.map(renderizarBloco)}
          {criando?.faixa === "alternativo" ? <Fantasma criando={criando} faixas={faixas} /> : null}
          {rascunho?.faixa === "alternativo" ? (
            <EditorDeRascunho
              rascunho={rascunho}
              aoEscrever={(texto) => definirRascunho({ ...rascunho, texto })}
              aoConfirmar={confirmarRascunho}
              aoCancelar={() => definirRascunho(null)}
            />
          ) : null}
        </div>

        {indiceDoAgora !== null ? (
          <div className="now" style={{ "--i": indiceDoAgora } as React.CSSProperties}>
            <div className="lozenge">
              {String(Math.floor((agora?.minutos ?? 0) / 60)).padStart(2, "0")}:
              {String((agora?.minutos ?? 0) % 60).padStart(2, "0")}
            </div>
            <div className="line" />
            <div className="echo" />
          </div>
        ) : null}

        {blocos.length === 0 && !criando ? (
          <p className="dica-vazia">
            Clique num horário para escrever, ou arraste por vários para abrir um bloco —
            como mesclar células na planilha.
          </p>
        ) : null}

        {blocoSelecionado && editando !== blocoSelecionado.id ? (
          <div className="toolbar" style={posicaoDaBarra}>
            <button
              type="button"
              className={blocoSelecionado.estado === "feito" ? "feito on" : "feito"}
              onClick={() => marcar(blocoSelecionado, blocoSelecionado.estado === "feito" ? null : "feito")}
            >
              Feito
            </button>
            <button
              type="button"
              className={blocoSelecionado.estado === "nao-feito" ? "naofiz on" : "naofiz"}
              onClick={() =>
                blocoSelecionado.estado === "nao-feito"
                  ? marcar(blocoSelecionado, null)
                  : definirMotivoDe(blocoSelecionado)
              }
            >
              Não fiz
            </button>
            <button
              type="button"
              className={blocoSelecionado.estado === "adiado" ? "on" : ""}
              onClick={() =>
                marcar(blocoSelecionado, blocoSelecionado.estado === "adiado" ? null : "adiado")
              }
            >
              Adiar
            </button>
            <span className="div" />
            <button
              type="button"
              className={blocoSelecionado.recorrenciaId ? "repete on" : "repete"}
              onClick={() => definirRepetindo(blocoSelecionado)}
              title={blocoSelecionado.recorrenciaId ? "Mudar a repetição deste dia em diante" : "Fazer este bloco se repetir"}
            >
              {blocoSelecionado.recorrenciaId ? "↻ Repetição" : "Repetir"}
            </button>
            <span className="div" />
            <span className="inks">
              {TINTAS.map((tinta) => (
                <button
                  key={tinta.chave}
                  type="button"
                  title={tinta.rotulo}
                  aria-label={tinta.rotulo}
                  className={`ink${blocoSelecionado.tinta === tinta.chave ? " on" : ""}`}
                  style={{ background: `var(--t-${tinta.classe})` }}
                  onClick={() =>
                    editarDia((d) =>
                      definirTintaDoBloco(
                        d,
                        blocoSelecionado.id,
                        blocoSelecionado.tinta === tinta.chave ? undefined : tinta.chave,
                      ),
                    )
                  }
                />
              ))}
            </span>
          </div>
        ) : null}
      </div>

      {efetivo.ocultas.length > 0 ? (
        // O que deveria acontecer hoje e não aparece: nunca some sem rastro.
        <div className="fora-do-dia">
          <span className="sc">Fora deste dia</span>
          {efetivo.ocultas.map((oculta) => (
            <span key={oculta.bloco.id} className="item">
              <b>{oculta.bloco.texto}</b>{" "}
              <span className="num">{rotuloDeIntervalo(oculta.bloco.inicio, oculta.bloco.fim)}</span>{" "}
              {oculta.motivo === "pulada" && oculta.recorrencia ? (
                <button
                  type="button"
                  className="elo"
                  onClick={() => aplicar((p) => voltarAoPadrao(p, oculta.recorrencia!.id, data))}
                >
                  trazer de volta
                </button>
              ) : (
                <em>{oculta.recorrencia ? "horário ocupado" : "a rotina cedeu o horário"}</em>
              )}
            </span>
          ))}
        </div>
      ) : null}

      <div className="linha-botoes acoes-dia">
        <button
          type="button"
          className="botao mini"
          onClick={() => aplicar((p) => aplicarRotina(p, data))}
        >
          Aplicar rotina
        </button>
        <button
          type="button"
          className="botao mini"
          onClick={() => aplicar((p) => salvarDiaComoRotina(p, data))}
          title="Este dia vira o modelo para as próximas semanas"
        >
          Salvar como rotina
        </button>
        <select
          className="botao mini"
          value=""
          onChange={(e) => {
            const slug = e.target.value as (typeof SLUGS_DIAS)[number];
            if (!slug) return;
            aplicar((p) => copiarDia(p, data, dataDoSlug(semanaId, slug)));
            e.target.value = "";
          }}
        >
          <option value="">Copiar para…</option>
          {SLUGS_DIAS.filter((slug) => dataDoSlug(semanaId, slug) !== data).map((slug) => (
            <option key={slug} value={slug}>
              {ABREVIACOES_DIAS[slug]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="botao mini perigo"
          onClick={() => aplicar((p) => limparDia(p, data))}
          title="Tira os blocos do dia. Os compromissos que se repetem ficam."
        >
          Limpar dia
        </button>
      </div>

      {repetindo ? (
        <DialogoDeRepeticao data={data} bloco={repetindo} aoFechar={() => definirRepetindo(null)} />
      ) : null}

      {aviso ? (
        <div className="aviso" role="status">
          {aviso}
          <button
            type="button"
            className="elo"
            onClick={() => {
              desfazer();
              definirAviso(null);
            }}
          >
            desfazer
          </button>
        </div>
      ) : null}

      {motivoDe ? (
        <DialogoDeMotivo
          bloco={motivoDe}
          aoCancelar={() => definirMotivoDe(null)}
          aoConfirmar={(motivo) => {
            marcar(motivoDe, "nao-feito", motivo);
            definirMotivoDe(null);
          }}
        />
      ) : null}
    </>
  );
}

function EditorDeRascunho({
  rascunho,
  aoEscrever,
  aoConfirmar,
  aoCancelar,
}: {
  rascunho: { primeiro: number; ultimo: number; texto: string };
  aoEscrever: (texto: string) => void;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  const quantidade = rascunho.ultimo - rascunho.primeiro + 1;
  return (
    <div
      className={`blk rascunho ${classeDeTamanho(quantidade, rascunho.texto)}`}
      style={{ "--i": rascunho.primeiro, "--n": quantidade } as React.CSSProperties}
    >
      <textarea
        autoFocus
        value={rascunho.texto}
        onChange={(evento) => aoEscrever(evento.target.value)}
        onBlur={aoConfirmar}
        onKeyDown={(evento) => {
          if (evento.key === "Enter" && !evento.shiftKey) {
            evento.preventDefault();
            evento.currentTarget.blur();
          }
          if (evento.key === "Escape") aoCancelar();
        }}
        placeholder="o que vai aqui?"
        aria-label="Texto do novo bloco"
      />
    </div>
  );
}

function Fantasma({
  criando,
  faixas,
}: {
  criando: { a: number; b: number };
  faixas: ReturnType<typeof useFaixas>;
}) {
  const a = Math.min(criando.a, criando.b);
  const b = Math.max(criando.a, criando.b);
  const minutos = (faixas[b]?.fim ?? 0) - (faixas[a]?.inicio ?? 0);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  const duracao = horas ? `${horas}h${resto ? String(resto).padStart(2, "0") : ""}` : `${resto}min`;

  return (
    <div className="ghost" style={{ "--i": a, "--n": b - a + 1 } as React.CSSProperties}>
      <span className="lab">novo bloco</span>
      <span className="dur">{duracao}</span>
    </div>
  );
}

function DialogoDeMotivo({
  bloco,
  aoCancelar,
  aoConfirmar,
}: {
  bloco: Bloco;
  aoCancelar: () => void;
  aoConfirmar: (motivo: string) => void;
}) {
  const [motivo, definirMotivo] = useState(bloco.motivo ?? "");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog className="painel" ref={ref} onClose={aoCancelar}>
      <header>
        <h2>Não fiz</h2>
        <span className="eyebrow">{bloco.texto}</span>
      </header>
      <form
        className="corpo"
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          aoConfirmar(motivo);
        }}
      >
        <label className="campo">
          <span>Por quê?</span>
          <input
            autoFocus
            value={motivo}
            onChange={(e) => definirMotivo(e.target.value)}
            placeholder="saiu do meu horário"
          />
        </label>
        <p className="nota">
          O motivo vai para o diário do dia, na mesma linha do bloco — como você escrevia à mão.
        </p>
        <div className="linha-botoes">
          <button type="submit" className="botao principal">
            Anotar
          </button>
          <button type="button" className="botao" onClick={aoCancelar}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
