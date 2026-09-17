import { gravarPlanner, lerPlanner, lerVersao } from "@/lib/servidor/armazem";

/**
 * O ponto de encontro dos aparelhos.
 *
 * A credencial é a impressão da chave (SHA-256), mandada no cabeçalho e nunca
 * na URL — endereço vai para log de servidor, cabeçalho não. O servidor nunca
 * vê a chave, mas o planner chega e fica em texto legível (jsonb): quem tiver
 * acesso ao banco lê o conteúdo, só não sabe de quem é nem consegue gravar por
 * cima. Cifrar no aparelho antes de enviar é o passo que falta.
 */

export const dynamic = "force-dynamic";

/** Um planner de um ano inteiro não chega perto disso; o limite é contra abuso. */
const TAMANHO_MAXIMO = 4 * 1024 * 1024;

function impressaoDoPedido(pedido: Request): string | null {
  const bruta = pedido.headers.get("x-impressao")?.trim().toLowerCase();
  return bruta && /^[0-9a-f]{64}$/.test(bruta) ? bruta : null;
}

function semCache(dados: unknown, status = 200): Response {
  return Response.json(dados, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function GET(pedido: Request): Promise<Response> {
  const impressao = impressaoDoPedido(pedido);
  if (!impressao) return semCache({ erro: "impressão inválida" }, 400);

  // O aparelho diz que versão já tem: se é a mesma, não há por que mandar o
  // planner inteiro (que, com anos de diário, passa de um megabyte).
  const versaoConhecida = Number(pedido.headers.get("x-versao") ?? NaN);
  if (Number.isInteger(versaoConhecida) && versaoConhecida > 0) {
    const versao = await lerVersao(impressao);
    if (versao === versaoConhecida) return semCache({ versao, inalterado: true });
  }

  const guardado = await lerPlanner(impressao);
  if (!guardado) return semCache({ versao: 0, planner: null });
  return semCache(guardado);
}

export async function PUT(pedido: Request): Promise<Response> {
  const impressao = impressaoDoPedido(pedido);
  if (!impressao) return semCache({ erro: "impressão inválida" }, 400);

  const tamanho = Number(pedido.headers.get("content-length") ?? 0);
  if (tamanho > TAMANHO_MAXIMO) return semCache({ erro: "planner grande demais" }, 413);

  let corpo: { versaoEsperada?: unknown; planner?: unknown };
  try {
    corpo = (await pedido.json()) as typeof corpo;
  } catch {
    return semCache({ erro: "corpo inválido" }, 400);
  }

  const versaoEsperada = Number(corpo.versaoEsperada);
  if (!Number.isInteger(versaoEsperada) || versaoEsperada < 0) {
    return semCache({ erro: "versão inválida" }, 400);
  }
  if (!corpo.planner || typeof corpo.planner !== "object") {
    return semCache({ erro: "planner ausente" }, 400);
  }

  const resultado = await gravarPlanner(impressao, versaoEsperada, corpo.planner);
  if (!resultado.ok && resultado.esquemaVelho) {
    // 426: o aparelho está com o app desatualizado. Gravar descartaria campos que
    // ele não conhece; ele se atualiza sozinho em seguida e sincroniza então.
    return semCache({ erro: "atualize o app neste aparelho" }, 426);
  }
  if (!resultado.ok) {
    // 409: outro aparelho gravou primeiro. Devolve o que existe para o
    // navegador mesclar e tentar de novo — ninguém perde o que escreveu.
    return semCache({ conflito: true, ...(resultado.atual ?? { versao: 0, planner: null }) }, 409);
  }
  return semCache({ versao: resultado.guardado?.versao ?? versaoEsperada + 1 });
}
