/**
 * A rodada de sincronização, num lugar só.
 *
 * O componente que roda sozinho (no relógio, no foco, depois de editar) e o
 * botão "Sincronizar agora" chamam exatamente isto — com a mesma trava de
 * concorrência, para duas chamadas nunca se atropelarem.
 */

import { usePlannerStore } from "@/lib/estado/planner-store";
import { impressaoDaChave } from "./chave";
import { guardarVersao, sincronizar } from "./cliente";

let emAndamento: Promise<void> | null = null;

export function executarSincronizacao(): Promise<void> {
  if (emAndamento) return emAndamento;

  const { sincronia, marcarSincronia, aplicarRemoto } = usePlannerStore.getState();
  const chave = sincronia.chave;
  if (!chave) return Promise.resolve();

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    marcarSincronia({ estado: "sem-rede" });
    return Promise.resolve();
  }

  emAndamento = (async () => {
    marcarSincronia({ estado: "sincronizando" });
    try {
      const impressao = await impressaoDaChave(chave);
      const resultado = await sincronizar(usePlannerStore.getState().planner, impressao);
      guardarVersao(resultado.versao);
      if (resultado.mudouAqui) aplicarRemoto(resultado.planner);
      marcarSincronia({ estado: "ociosa", em: Date.now(), detalhe: undefined });
    } catch (erro) {
      marcarSincronia({
        estado: "erro",
        detalhe: erro instanceof Error ? erro.message : "não deu para sincronizar",
      });
    } finally {
      emAndamento = null;
    }
  })();

  return emAndamento;
}
