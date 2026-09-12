/**
 * A chave de sincronismo.
 *
 * Sem conta e sem senha, ela é a única credencial: quem tem a chave vê o
 * planner. Por isso são 160 bits de aleatoriedade do sistema — adivinhar está
 * fora de cogitação — escritos num alfabeto sem I, L, O e U, para ninguém
 * confundir letra com número ao copiar de um aparelho para o outro.
 *
 * O servidor guarda só o hash: um vazamento do banco não devolve as chaves.
 */

const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford, sem I L O U
const GRUPOS = 8;
const LETRAS_POR_GRUPO = 4;
const TOTAL_DE_LETRAS = GRUPOS * LETRAS_POR_GRUPO;

export function gerarChave(): string {
  const bytes = new Uint8Array(TOTAL_DE_LETRAS);
  crypto.getRandomValues(bytes);
  const letras = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
  return formatarChave(letras);
}

/** "ABCD-EFGH-…" — grupos de quatro, do jeito que se digita sem errar. */
export function formatarChave(bruta: string): string {
  const limpa = normalizarChave(bruta);
  const grupos: string[] = [];
  for (let i = 0; i < limpa.length; i += LETRAS_POR_GRUPO) {
    grupos.push(limpa.slice(i, i + LETRAS_POR_GRUPO));
  }
  return grupos.join("-");
}

/** Tira hífens, espaços e ambiguidades comuns de digitação. */
export function normalizarChave(bruta: string): string {
  return bruta
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0")
    .replace(/U/g, "V")
    .replace(/[^0-9A-Z]/g, "");
}

export function chaveEhValida(bruta: string): boolean {
  const limpa = normalizarChave(bruta);
  if (limpa.length !== TOTAL_DE_LETRAS) return false;
  return [...limpa].every((letra) => ALFABETO.includes(letra));
}

/** SHA-256 em hexadecimal — é isto que vai para o servidor, nunca a chave. */
export async function impressaoDaChave(bruta: string): Promise<string> {
  const dados = new TextEncoder().encode(`iplanner:${normalizarChave(bruta)}`);
  const resumo = await crypto.subtle.digest("SHA-256", dados);
  return Array.from(new Uint8Array(resumo), (b) => b.toString(16).padStart(2, "0")).join("");
}
