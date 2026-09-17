"use client";

import { useEffect, useRef, useState } from "react";

import { useAplicar, useFaixas, usePlanner } from "@/ganchos/planner";
import {
  diaDaSemanaISO,
  diaEmCurso,
  formatarDiaMes,
  ABREVIACOES_DIAS,
  slugDoDia,
  ultimoDiaDoMes,
} from "@/lib/dominio/datas";
import { rotuloDeMinutos } from "@/lib/dominio/horarios";
import {
  acharRecorrencia,
  criarRecorrencia,
  definirFimDaRecorrencia,
  descreverRegra,
  editarDesteDiaEmDiante,
  nomeDoDiaDaSemanaISO,
  pararDesteDiaEmDiante,
  proximasDatas,
  regraValida,
  versaoVigente,
  voltarAoPadrao,
} from "@/lib/dominio/recorrencias";
import type {
  Bloco,
  DataISO,
  DiaDaSemanaISO,
  OrdemNoMes,
  Recorrencia,
  RegraDeRepeticao,
} from "@/lib/dominio/tipos";

type Tipo = "diaria" | "semanal" | "mensal";

const LETRAS: { dia: DiaDaSemanaISO; letra: string; nome: string }[] = [
  { dia: 1, letra: "S", nome: "segunda" },
  { dia: 2, letra: "T", nome: "terça" },
  { dia: 3, letra: "Q", nome: "quarta" },
  { dia: 4, letra: "Q", nome: "quinta" },
  { dia: 5, letra: "S", nome: "sexta" },
  { dia: 6, letra: "S", nome: "sábado" },
  { dia: 7, letra: "D", nome: "domingo" },
];

const ORDINAIS: Record<string, string> = { "1": "1º", "2": "2º", "3": "3º", "4": "4º", "-1": "último" };

interface Props {
  data: DataISO;
  bloco: Bloco;
  aoFechar: () => void;
}

/**
 * "Repetir…": transforma um bloco em compromisso que se repete, ou muda a série
 * de um que já se repete — sempre deste dia em diante.
 */
export function DialogoDeRepeticao({ data, bloco, aoFechar }: Props) {
  const planner = usePlanner();
  const aplicar = useAplicar();
  const faixas = useFaixas();
  const ref = useRef<HTMLDialogElement>(null);
  const hoje = diaEmCurso();

  const recorrencia = acharRecorrencia(planner, bloco.recorrenciaId);
  const versao = recorrencia ? versaoVigente(recorrencia, data) : null;
  const editando = Boolean(recorrencia && versao);

  const diaDoMes = Number(data.slice(8, 10));
  const ehUltimaSemanaDoMes = diaDoMes + 7 > ultimoDiaDoMes(data);
  const regraInicial: RegraDeRepeticao = versao?.regra ?? { tipo: "semanal", intervalo: 1, dias: [diaDaSemanaISO(data)] };

  const [tipo, definirTipo] = useState<Tipo>(regraInicial.tipo === "unica" ? "semanal" : regraInicial.tipo);
  const [intervalo, definirIntervalo] = useState(regraInicial.tipo === "unica" ? 1 : regraInicial.intervalo);
  const [dias, definirDias] = useState<DiaDaSemanaISO[]>(
    regraInicial.tipo === "semanal" ? regraInicial.dias : [diaDaSemanaISO(data)],
  );
  const [modoMensal, definirModoMensal] = useState<"dia" | "posicao">(
    regraInicial.tipo === "mensal" ? regraInicial.modo : "dia",
  );
  const [ordem, definirOrdem] = useState<OrdemNoMes>(
    regraInicial.tipo === "mensal" && regraInicial.modo === "posicao"
      ? regraInicial.ordem
      : (Math.min(4, Math.ceil(diaDoMes / 7)) as OrdemNoMes),
  );
  // O dia do mês é o da REGRA, não o da ocorrência aberta: em 28/02, uma série
  // "todo dia 31" continua sendo dia 31 depois de salvar.
  const [diaDaRegra, definirDiaDaRegra] = useState(
    regraInicial.tipo === "mensal" && regraInicial.modo === "dia" ? regraInicial.dia : diaDoMes,
  );
  const [ate, definirAte] = useState<string>(recorrencia?.ate ?? "");
  const [texto, definirTexto] = useState(versao?.texto ?? bloco.texto);
  const [inicio, definirInicio] = useState(versao?.inicio ?? bloco.inicio);
  const [fim, definirFim] = useState(versao?.fim ?? bloco.fim);
  // A coluna vem da série; o bloco em mãos pode estar mudado só neste dia.
  const faixa = versao?.faixa ?? bloco.faixa;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const regra: RegraDeRepeticao =
    tipo === "diaria"
      ? { tipo, intervalo }
      : tipo === "semanal"
        ? { tipo, intervalo, dias: [...dias].sort((a, b) => a - b) }
        : modoMensal === "dia"
          ? { tipo, intervalo, modo: "dia", dia: diaDaRegra }
          : { tipo, intervalo, modo: "posicao", ordem, diaDaSemana: diaDaSemanaISO(data) };

  // Mostrar as próximas datas resolve na hora as surpresas ("a cada 2 semanas" começa quando?).
  const proximas = (() => {
    if (!regraValida(regra)) return [];
    const provisoria: Recorrencia = {
      id: "previa",
      versoes: [
        {
          id: data,
          desde: data,
          faixa,
          inicio,
          fim,
          texto: texto.trim() || "—",
          regra,
        },
      ],
      ...(ate ? { ate } : {}),
    };
    return proximasDatas(provisoria, data < hoje ? hoje : data, 4);
  })();

  // Sem nenhuma data pela frente (um "Até" antes da primeira ocorrência, por
  // exemplo) não há o que salvar — e sumir sem avisar seria pior.
  const valida =
    regraValida(regra) && texto.trim() !== "" && inicio < fim && (!ate || ate >= data) && proximas.length > 0;

  const salvar = () => {
    if (!valida) return;
    if (editando && recorrencia) {
      aplicar((p) => {
        let proximo = editarDesteDiaEmDiante(p, recorrencia.id, data, {
          faixa,
          inicio,
          fim,
          texto,
          ...(versao?.tinta ? { tinta: versao.tinta } : {}),
          regra,
        });
        if ((ate || null) !== (recorrencia.ate ?? null)) proximo = definirFimDaRecorrencia(proximo, recorrencia.id, ate || null);
        return proximo;
      });
    } else {
      aplicar((p) => criarRecorrencia(p, data, bloco.id, regra, { hoje, ate: ate || null })?.planner ?? p);
    }
    aoFechar();
  };

  const parar = () => {
    if (!recorrencia) return;
    if (data < hoje) {
      const confirmou = window.confirm(
        "Parar a partir de um dia que já passou tira este compromisso também dos dias entre ele e hoje. Continuar?",
      );
      if (!confirmou) return;
    }
    aplicar((p) => pararDesteDiaEmDiante(p, recorrencia.id, data));
    aoFechar();
  };

  const nomeDoDia = nomeDoDiaDaSemanaISO(diaDaSemanaISO(data));

  return (
    <dialog className="painel repeticao" ref={ref} onClose={aoFechar}>
      <header>
        <h2>{editando ? "Repetição" : "Repetir"}</h2>
        <span className="eyebrow">{bloco.texto}</span>
      </header>
      <form
        className="corpo"
        method="dialog"
        onSubmit={(evento) => {
          evento.preventDefault();
          salvar();
        }}
      >
        {editando ? (
          <>
            <label className="campo">
              <span>O quê</span>
              <input value={texto} onChange={(e) => definirTexto(e.target.value)} />
            </label>
            <div className="campo">
              <span>Horário</span>
              <div className="linha-botoes" style={{ alignItems: "center" }}>
                <select
                  className="botao"
                  value={inicio}
                  onChange={(e) => {
                    const novo = Number(e.target.value);
                    definirInicio(novo);
                    if (fim <= novo) definirFim(faixas.find((f) => f.inicio === novo)?.fim ?? novo + 60);
                  }}
                  aria-label="Começa"
                >
                  {faixas.map((f) => (
                    <option key={f.inicio} value={f.inicio}>
                      {rotuloDeMinutos(f.inicio)}
                    </option>
                  ))}
                </select>
                <span className="nota" style={{ fontStyle: "normal" }}>até</span>
                <select className="botao" value={fim} onChange={(e) => definirFim(Number(e.target.value))} aria-label="Termina">
                  {faixas
                    .filter((f) => f.fim > inicio)
                    .map((f) => (
                      <option key={f.fim} value={f.fim}>
                        {rotuloDeMinutos(f.fim)}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </>
        ) : null}

        <div className="campo">
          <span>Repete</span>
          <div className="segmentos" role="radiogroup" aria-label="Repete">
            {(
              [
                ["diaria", "Todo dia"],
                ["semanal", "Toda semana"],
                ["mensal", "Todo mês"],
              ] as [Tipo, string][]
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                role="radio"
                aria-checked={tipo === valor}
                onClick={() => definirTipo(valor)}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>

        <label className="campo campo-linha">
          <span>A cada</span>
          <input
            type="number"
            min={1}
            max={52}
            value={intervalo}
            onChange={(e) => definirIntervalo(Math.max(1, Math.min(52, Math.round(Number(e.target.value) || 1))))}
            style={{ width: "64px" }}
          />
          <em className="unidade">
            {tipo === "diaria" ? (intervalo === 1 ? "dia" : "dias") : tipo === "semanal" ? (intervalo === 1 ? "semana" : "semanas") : intervalo === 1 ? "mês" : "meses"}
          </em>
        </label>

        {tipo === "semanal" ? (
          <div className="campo">
            <span>Nos dias</span>
            <div className="dias-da-semana">
              {LETRAS.map(({ dia, letra, nome }) => (
                <button
                  key={dia}
                  type="button"
                  aria-pressed={dias.includes(dia)}
                  aria-label={nome}
                  title={nome}
                  onClick={() =>
                    definirDias((atuais) =>
                      atuais.includes(dia) ? atuais.filter((d) => d !== dia) : [...atuais, dia],
                    )
                  }
                >
                  {letra}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {tipo === "mensal" ? (
          <div className="campo">
            <span>No mês</span>
            <label className="opcao">
              <input
                type="radio"
                checked={modoMensal === "dia"}
                onChange={() => {
                  definirModoMensal("dia");
                  definirDiaDaRegra(diaDoMes);
                }}
              />{" "}
              no dia {diaDaRegra}
              {diaDaRegra !== diaDoMes ? <em className="unidade"> (hoje caiu no dia {diaDoMes})</em> : null}
            </label>
            <label className="opcao">
              <input
                type="radio"
                checked={modoMensal === "posicao" && ordem !== -1}
                onChange={() => {
                  definirModoMensal("posicao");
                  definirOrdem(Math.min(4, Math.ceil(diaDoMes / 7)) as OrdemNoMes);
                }}
              />{" "}
              no {ORDINAIS[String(Math.min(4, Math.ceil(diaDoMes / 7)))]} {nomeDoDia}
            </label>
            {ehUltimaSemanaDoMes ? (
              <label className="opcao">
                <input
                  type="radio"
                  checked={modoMensal === "posicao" && ordem === -1}
                  onChange={() => {
                    definirModoMensal("posicao");
                    definirOrdem(-1);
                  }}
                />{" "}
                no último {nomeDoDia}
              </label>
            ) : null}
          </div>
        ) : null}

        <label className="campo campo-linha">
          <span>Até</span>
          <input type="date" value={ate} min={data} onChange={(e) => definirAte(e.target.value)} />
          <em className="unidade">{ate ? "" : "sem data para acabar"}</em>
        </label>

        <div className="proximas">
          <span className="sc">{regraValida(regra) ? descreverRegra(regra) : "escolha ao menos um dia"}</span>
          <span className="num">
            {proximas.length > 0
              ? proximas.map((d) => `${ABREVIACOES_DIAS[slugDoDia(d)].toLowerCase()} ${formatarDiaMes(d)}`).join(" · ")
              : "—"}
          </span>
          {bloco.fim > 1440 ? (
            <em className="nota">Depois da meia-noite conta como o dia anterior, como na grade.</em>
          ) : null}
        </div>

        <div className="linha-botoes">
          <button type="submit" className="botao principal" disabled={!valida}>
            {editando ? "Salvar deste dia em diante" : "Repetir"}
          </button>
          <button type="button" className="botao" onClick={aoFechar}>
            Cancelar
          </button>
        </div>

        {editando && recorrencia ? (
          <div className="linha-botoes acoes-da-serie">
            {bloco.sobrescreve ? (
              <button
                type="button"
                className="botao mini"
                onClick={() => {
                  aplicar((p) => voltarAoPadrao(p, recorrencia.id, data));
                  aoFechar();
                }}
              >
                Voltar este dia ao padrão
              </button>
            ) : null}
            <button type="button" className="botao mini perigo" onClick={parar}>
              Parar de repetir a partir deste dia
            </button>
          </div>
        ) : null}

        <p className="nota">
          {editando
            ? "Mudar aqui vale deste dia em diante; os dias que já passaram ficam como foram. Para mudar só este dia, edite o bloco na grade."
            : "O bloco passa a aparecer sozinho nos próximos dias. Mudar um dia só é editar o bloco na grade daquele dia."}
        </p>
      </form>
    </dialog>
  );
}
