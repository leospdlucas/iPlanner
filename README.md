# iPlanner

*Meu planejamento do cotidiano.*

O planner semanal que substitui a planilha `qui_6Mai_Dom_10Mai_Rani.xlsx` — mesma estrutura,
mesmos rótulos, mesmos horários, mas sem precisar mesclar célula, copiar arquivo a cada semana
nem contar indicador à mão.

A análise da planilha original e as decisões de produto estão em [`docs/ESPEC.md`](docs/ESPEC.md).

## O que ele faz

- **Dia** (abas Segunda a Domingo): a grade dos 30 horários da planilha — de hora em hora das
  7h às 9h, de meia em meia das 9h às 21h, de hora em hora até 00h — com as duas colunas
  **Planejamento Diário** e **Planejamento Alternativo**. Arrastar pelos horários cria um bloco
  (o equivalente a mesclar células); as alças redimensionam; arrastar o corpo move, inclusive
  entre as duas colunas. Cada bloco pode virar **feito**, **não fiz** (com o motivo, que vai
  para o diário na mesma linha que você escrevia à mão) ou **adiado** (abre uma pendência na
  semana). Ao lado, **Anotações / Diário** em papel pautado.
- **Metas** (aba "Metas Semanais e Mensais"): Mês, Primeira e Última Semana preenchidos
  sozinhos; **Compromissos para nos concentrar** e **Metas e Planos**; **Indicadores** com meta
  mensal e semanal digitadas e o realizado contado pelo app; **Compromissos Adiados** com prazo
  (o que não se resolve passa sozinho para a semana seguinte); **Outras Metas Pessoais ou da
  Dupla**; e a **Lista de tarefas** (O quê? / Como? / Quando? / Com quem?) com os compromissos
  espelhados no topo — o que na planilha eram as fórmulas `=B6…=B11`, agora sem mostrar "0".
- **Panorama**: a semana inteira lado a lado, o que a planilha não conseguia mostrar porque
  cada dia era uma aba.
- **Rotina**: salve um dia como rotina do dia da semana; toda semana nova já nasce com ela.
- **Planilha**: exporta a semana em `.xlsx` no layout original (oito abas, moldura, faixas,
  mesclagens) e importa as planilhas que você já tem.
- **Sincronismo entre aparelhos**, sem conta e sem senha: um aparelho gera uma chave, o outro
  entra com ela, e os dois passam a ver o mesmo planner. Cada um continua funcionando offline; o
  que foi escrito nos dois lados é **juntado**, não substituído (ver "Como o sincronismo junta").
- **Backup** em JSON, **impressão** em A4 paisagem (uma página por painel, como a planilha) e
  **PWA** instalável, que funciona offline.

Os dados ficam **no seu aparelho** (IndexedDB). Com o sincronismo ligado, uma cópia também fica
no servidor, identificada apenas pela impressão (SHA-256) da chave — o servidor nunca vê a chave
e não sabe de quem é o planner. Sem sincronismo, nada sai do aparelho.

## Como o sincronismo junta

Cada bloco, compromisso, meta, tarefa e diário carrega a hora da última edição; apagar deixa uma
lápide. Ao sincronizar, o aparelho busca o que está no servidor, junta item a item (vence o
carimbo mais novo; some o que tem lápide mais nova que a última edição) e só então grava,
dizendo qual versão leu. Se outro aparelho gravou no meio do caminho, o servidor recusa e
devolve o que tem — a rodada recomeça com o material novo. É por isso que dois aparelhos podem
escrever ao mesmo tempo sem que um apague o outro.

Ligar em **Ajustes → Sincronizar entre aparelhos**. A chave é a credencial: quem a tem enxerga o
planner. Sincroniza ao abrir, ao voltar o foco, quando a rede volta, a cada 20 s e logo depois de
cada edição.

## Rodar

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # build de produção
npm run teste      # testes (Vitest)
npm run verificar  # tsc --noEmit
npm run lint
```

O teste da planilha real (`src/lib/planilha/planilha.test.ts`) só roda se houver um
`qui_6Mai_Dom_10Mai_Rani.xlsx` na raiz — planilhas ficam fora do repositório por serem dados
pessoais (veja `.gitignore`).

## Atalhos

| Tecla | O que faz |
|---|---|
| `[` e `]` | dia anterior / próximo |
| `H` | volta para hoje |
| `Ctrl+Z` / `Ctrl+Shift+Z` | desfazer / refazer |
| `Enter` | edita o bloco selecionado |
| `↑` `↓` | move o bloco selecionado uma faixa |
| `Shift+↑` `Shift+↓` | estica ou encolhe o bloco |
| `Delete` | apaga o bloco selecionado |

## Estrutura

```
src/lib/dominio/     tipos, régua de horários, datas, blocos, rotina, indicadores, tarefas
src/lib/estado/      store (zustand) + persistência no IndexedDB, com desfazer/refazer
src/lib/planilha/    layout do arquivo original, exportação e importação .xlsx (exceljs)
src/componentes/     casco (capa, abas, espelho), dia, metas, panorama, ajustes, sistema
src/app/             rotas (App Router), tema em globals.css, manifest e /api/versao
```

## Versão

`src/lib/versao.ts` é a fonte única (`VERSAO`), o mesmo número fica em `package.json`, e
`/api/versao` responde a versão publicada. O app compara as duas ao abrir, ao voltar o foco e a
cada 5 minutos: se o servidor estiver à frente, limpa o cache do PWA e recarrega sozinho.
Ao publicar: `patch` para correção, `minor` para recurso novo, `major` para quebra.

## Publicar

Deploy padrão do Next na Vercel. Para o **sincronismo**, defina `DATABASE_URL` apontando para um
Postgres (Neon, Vercel Postgres, o que preferir) nas variáveis de ambiente do projeto; a tabela
`planner_sincronizado` é criada sozinha na primeira gravação. Sem `DATABASE_URL`, o app funciona
normalmente — só sem sincronismo — e em desenvolvimento ele guarda em `.sincronia/`, fora do
repositório, para dar para testar sem subir banco.
