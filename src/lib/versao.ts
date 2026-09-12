/**
 * Versão do app, em semver (Major.Minor.Patch).
 *
 * Fonte única: mude AQUI a cada publicação e mantenha o mesmo número em
 * package.json. Como bumpar:
 *   - PATCH (1.0.0 -> 1.0.1): correção que não muda comportamento.
 *   - MINOR (1.0.1 -> 1.1.0): recurso novo, sem quebrar o que existia.
 *   - MAJOR (1.1.0 -> 2.0.0): mudança que quebra uso anterior.
 *
 * O número é embutido no build. Um navegador aberto guarda a versão de quando
 * carregou; o servidor, depois de um deploy, passa a responder a versão nova.
 * É essa diferença que o verificador usa para saber que há atualização — e é
 * também o que nomeia o cache do service worker, já que o registro pede
 * /sw.js?v=<VERSAO>.
 */
export const VERSAO = "1.1.0";

/** [major, minor, patch] ou null se o texto não for uma versão válida. */
export function analisarVersao(versao: string): [number, number, number] | null {
  const m = /^\s*(\d+)\.(\d+)\.(\d+)/.exec(versao);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * -1 se a < b, 0 se iguais, 1 se a > b.
 *
 * Comparação numérica campo a campo, não alfabética: "1.0.10" é maior que
 * "1.0.9". Versão inválida conta como igual, porque o único efeito de "maior"
 * é recarregar a página — diante de uma resposta estranha, é melhor não fazer
 * nada do que recarregar em laço.
 */
export function compararVersoes(a: string, b: string): number {
  const partesA = analisarVersao(a);
  const partesB = analisarVersao(b);
  if (!partesA || !partesB) return 0;

  const [maiorA, menorA, correcaoA] = partesA;
  const [maiorB, menorB, correcaoB] = partesB;
  if (maiorA !== maiorB) return maiorA > maiorB ? 1 : -1;
  if (menorA !== menorB) return menorA > menorB ? 1 : -1;
  if (correcaoA !== correcaoB) return correcaoA > correcaoB ? 1 : -1;
  return 0;
}

/** true quando `candidata` é mais nova que `atual`. */
export function versaoEhMaior(candidata: string, atual: string): boolean {
  return compararVersoes(candidata, atual) === 1;
}
