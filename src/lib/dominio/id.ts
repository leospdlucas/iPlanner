/**
 * Ids das entidades do planner.
 *
 * Precisam ser únicos entre sessões (o planner viaja em JSON na exportação) e
 * legíveis o bastante para aparecer num diff sem assustar. O contador evita
 * colisão quando duas entidades nascem no mesmo milissegundo.
 */

let sequencia = 0;

export function novoId(prefixo: string): string {
  sequencia += 1;
  const aleatorio = Math.random().toString(36).slice(2, 10);
  return `${prefixo}-${aleatorio}${sequencia.toString(36)}`;
}
