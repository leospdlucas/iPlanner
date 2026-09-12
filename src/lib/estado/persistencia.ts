/**
 * Onde o planner mora: o IndexedDB do próprio aparelho.
 *
 * Sem login e sem servidor (ESPEC 2.1). A gravação é adiada alguns
 * milissegundos porque digitar dispara muitas mudanças seguidas e não vale
 * escrever a cada tecla; qualquer saída da página força a gravação pendente,
 * para nunca perder a última letra.
 */

import { del, get, set } from "idb-keyval";

import type { Planner } from "@/lib/dominio/tipos";

const CHAVE = "iplanner.planner";
const ESPERA_MS = 400;

let pendente: Planner | null = null;
let agendado: ReturnType<typeof setTimeout> | null = null;
let ouvintesLigados = false;

export function ehNavegador(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

export async function carregarPlanner(): Promise<Planner | null> {
  if (!ehNavegador()) return null;
  try {
    const guardado = await get<Planner>(CHAVE);
    return guardado ?? null;
  } catch {
    // Modo privado ou armazenamento bloqueado: o app segue em memória.
    return null;
  }
}

async function gravar(planner: Planner): Promise<void> {
  try {
    await set(CHAVE, planner);
  } catch {
    // Sem espaço ou sem permissão: nada a fazer além de não quebrar a digitação.
  }
}

/** Grava agora o que estiver pendente (chamado ao sair da página). */
export function descarregarPendente(): void {
  if (agendado) {
    clearTimeout(agendado);
    agendado = null;
  }
  if (pendente) {
    void gravar(pendente);
    pendente = null;
  }
}

function ligarOuvintes(): void {
  if (ouvintesLigados || !ehNavegador()) return;
  ouvintesLigados = true;
  window.addEventListener("pagehide", descarregarPendente);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") descarregarPendente();
  });
}

export function agendarGravacao(planner: Planner, aoSalvar?: () => void): void {
  if (!ehNavegador()) return;
  ligarOuvintes();
  pendente = planner;
  if (agendado) clearTimeout(agendado);
  agendado = setTimeout(() => {
    agendado = null;
    const alvo = pendente;
    pendente = null;
    if (alvo) void gravar(alvo).then(() => aoSalvar?.());
  }, ESPERA_MS);
}

export async function apagarTudo(): Promise<void> {
  if (!ehNavegador()) return;
  try {
    await del(CHAVE);
  } catch {
    // idem
  }
}
