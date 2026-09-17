/** Entrega um arquivo para a pessoa salvar, sem sair da página. */
export function baixar(conteudo: Blob, nome: string): void {
  const url = URL.createObjectURL(conteudo);
  const elo = document.createElement("a");
  elo.href = url;
  elo.download = nome;
  document.body.append(elo);
  elo.click();
  elo.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
