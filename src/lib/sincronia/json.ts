/**
 * JSON com as chaves em ordem.
 *
 * O Postgres guarda o planner como jsonb, que reordena as chaves. Comparar dois
 * planners com JSON.stringify comum dava "diferente" para o mesmo conteúdo — e
 * todo aparelho regravava o planner no servidor a cada rodada.
 */
export function jsonCanonico(valor: unknown): string {
  return JSON.stringify(ordenar(valor, false));
}

/**
 * O mesmo, mas tratando lista de itens com id como conjunto.
 *
 * A junção mantém a ordem do lado local e põe no fim o que só existe do outro —
 * o que dá, nos dois aparelhos, o mesmo conteúdo em ordens diferentes. Sem isto,
 * cada um acharia que o outro está desatualizado e regravaria o planner inteiro
 * a cada rodada, para sempre.
 */
export function jsonCanonicoSemOrdem(valor: unknown): string {
  return JSON.stringify(ordenar(valor, true));
}

function temId(valor: unknown): valor is { id: string } {
  return Boolean(valor) && typeof valor === "object" && typeof (valor as { id?: unknown }).id === "string";
}

function ordenar(valor: unknown, listasComoConjunto: boolean): unknown {
  if (Array.isArray(valor)) {
    const itens = valor.map((item) => ordenar(item, listasComoConjunto));
    if (listasComoConjunto && valor.every(temId)) {
      return [...itens].sort((a, b) => {
        const x = (a as { id: string }).id;
        const y = (b as { id: string }).id;
        return x < y ? -1 : x > y ? 1 : 0;
      });
    }
    return itens;
  }
  if (valor && typeof valor === "object") {
    const saida: Record<string, unknown> = {};
    for (const chave of Object.keys(valor as Record<string, unknown>).sort()) {
      const item = (valor as Record<string, unknown>)[chave];
      if (item !== undefined) saida[chave] = ordenar(item, listasComoConjunto);
    }
    return saida;
  }
  return valor;
}
