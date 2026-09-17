# iPlanner — Especificação

> Documento-fonte do app. A parte 1 é a análise da planilha original
> `qui_6Mai_Dom_10Mai_Rani.xlsx`, medida célula a célula; a parte 2 são as decisões de produto;
> a parte 3 é o modelo de dados e as regras. Toda a interface é em **português do Brasil**.

---

## Parte 1 — Como a planilha foi construída

### 1.1 Visão geral

- **O nome do arquivo** segue um padrão: `<dia-início>_<data>_<dia-fim>_<data>_<pessoa>`
  (`qui_6Mai_Dom_10Mai_Rani`). Ou seja: **uma planilha nova por semana, por pessoa**. A semana
  do arquivo é a de 04–10/05/2020 (a aba Quinta traz "Dia: 07/05/2020").
- **8 abas**, nesta ordem: `Metas Semanais e Mensais`, `Segunda`, `Terça`, `Quarta`, `Quinta`,
  `Sexta`, `Sábado`, `Domingo`.
- Não há formatação condicional, validação de dados, nomes definidos nem macros. A única
  automação são 6 fórmulas de espelhamento (ver 1.3). Datas, mês, contagem de indicadores e
  cópia da rotina eram feitos **à mão**.
- A Sexta tem *sparklines* acidentais na coluna de horários (B5:B25 → C:G). Ignorar.

### 1.2 Linguagem visual (idêntica em todas as abas)

| Elemento | Valor na planilha | Papel |
|---|---|---|
| Moldura | toda a borda da área usada preenchida com o tema `dk2` (#44546A) escurecido 25% ≈ **#333F50** | um quadro/prancheta escuro onde as folhas brancas se apoiam |
| Faixas de cabeçalho | tema `lt2` (#E7E6E6) escurecido 10% ≈ **#D0CECE**, texto preto centralizado | títulos de seção |
| Células | brancas, **bordas finas pretas** em toda a grade | papel pautado |
| Campos de meta | cinza muito claro **#F2F2F2** | valor-alvo digitado, diferente do realizado |
| Fonte | **Calibri 11** em tudo | — |
| Exceção | "TRABALHO" em **22 pt**, centralizado na vertical e na horizontal | blocos grandes ganham letra grande |
| Página | paisagem; cada painel cabe em uma folha | página 1 = planejamento, página 2 = anotações |
| Zoom | 80–82% | — |

Cada aba tem **dois painéis lado a lado**, separados por uma faixa estreita da moldura escura.
Painel esquerdo = planejamento; painel direito = anotações.

### 1.3 Aba "Metas Semanais e Mensais" (A1:V31)

Colunas: A (margem) · **B–H painel esquerdo** · I–J (faixa escura) · **K–R painel direito** · S (margem).

**Painel esquerdo — cabeçalho "Metas e planos Semanais e Mensais" (B2:H2)**

| Linha(s) | Conteúdo |
|---|---|
| 3 | rótulos: `Mês:` (B3:C3) · `Primeira Semana` (D3:E3) · `Última Semana` (F3:H3) |
| 4 | campos dos valores (B4:C4 · D4:E4 · F4:H4) |
| 5 | faixas: `Compromissos para nos concentrar` (B5:E5) · `Metas e Planos` (F5:H5) |
| 6–18 | **13 linhas pautadas**, em duas colunas |
| 19 | faixa: `Indicadores` (B19:C19) · `Meta Mensal` (D19) · `Realizado` (E19) · `Meta Semanal` (F19) · `Meta Semanal Realizado` (G19:H19) |
| 20–21 | `Compromissos` (B20:B21 mesclado) × `Realizados` (C20) / `Adiados` (C21); D20/D21 em **#F2F2F2** (meta mensal), E = realizado, F em **#F2F2F2** (meta semanal), G:H = realizado semanal |
| 22 | faixa: `Compromissos Adiados` (B22:G22) · `Prazo para cumprir` (H22) |
| 23–26 | **4 linhas** (texto + prazo) |
| 27 | faixa: `Outras Metas Pessoais ou da Dupla` (B27:H27) |
| 28–30 | **3 linhas** |

**Painel direito — cabeçalho "Anotações - Lista de tarefas" (K2:R2)**

| Linha(s) | Conteúdo |
|---|---|
| 3 | colunas: `O quê?` (K3:L3) · `Como?` (M3:N3) · `Quando?` (O3:P3) · `Com quem?` (Q3:R3) |
| 4–30 | **27 linhas**. K4:K9 contêm `=B6` … `=B11`: as 6 primeiras tarefas **espelham** os 6 primeiros compromissos — e mostram "0" quando o compromisso está vazio (defeito). |

### 1.4 Abas de dia "Segunda" … "Domingo" (A1:R34)

Colunas: A (margem) · B (horário) · **C–G Planejamento Diário** · **H–K Planejamento Alternativo**
· L–M (faixa escura) · **N–Q Anotações / Diário** · R (margem).

| Linha(s) | Conteúdo |
|---|---|
| 2 | `Mês: ` (B2:G2) · `Dia: ` (H2:K2) — digitados à mão ("Mês: MAIO", "Dia: 07/05/2020") |
| 3 | (B3 vazio) · faixa `Planejamento Diário` (C3:G3) · faixa `Planejamento Alternativo` (H3:K3) |
| 4–33 | **30 horários** na coluna B |

Os 30 horários, exatamente:

```
7h · 8h · 9h · 9:30 · 10h · 10:30 · 11h · 11:30 · 12h · 12:30 · 13h · 13:30 · 14h · 14:30
15h · 15:30 · 16h · 16:30 · 17h · 17:30 · 18h · 18:30 · 19h · 19:30 · 20h · 20:30 · 21h · 22h · 23h · 00h
```

= de hora em hora das 7h às 9h, **de meia em meia hora das 9h às 21h**, de hora em hora das 21h
até 00h. ("Xh" é texto; os ":30" são hora formatada `h:mm`.)

- **Planejamento Diário (C:G)**: uma linha por horário; atividade que dura mais de um horário é
  feita **mesclando células na vertical**. Texto sempre **centralizado**.
- **Atenção ao fim do bloco**: o rótulo da linha marca o **início** da faixa. "TRABALHO"
  (C6:G24) cobre da linha "9h" à linha "18h", ou seja, **9:00 até 18:30**; "ir para o horti
  fruiti e casas pedro" (C7:G13) vai de **9:30 até 13:00**; "aulas de inglês" (C18:G22), de
  **15:00 até 17:30**. O app guarda o fim exclusivo, e a importação segue essa regra.
- **Planejamento Alternativo (H:K)**: uma linha por horário, o plano B. Quase sempre vazio; na
  Sexta há um bloco mesclado vazio (H26:K29) → blocos também existem nessa coluna.
- **Anotações / Diário (N2:Q33)**: faixa + **31 linhas pautadas**. Uso real (Sexta, N5):
  *"lavar louça - não fiz-pq saiu do meu horario"* → o diário registra **o que não foi feito e
  por quê**.

### 1.5 Conteúdo real (como a pessoa usa)

- **Segunda / Quarta**: 8h "Acordar e sair"; bloco "TRABALHO" (22 pt) das 9h às 18:30.
  **Terça**: só o TRABALHO. Os três dias são cópias → **rotina de dias úteis repetida à mão**.
- **Quinta (07/05/2020)**: 8h acordar · 9h encontrar com juliete para entregar os quadros ·
  9:30–13h horti fruiti e casas pedro · 13h–14h almoçar · 14h colocar roupas para lavar ·
  14:30 lavar a louça · 15h–17:30 aulas de inglês · 17:30 lanchar · 18h colocar roupa para
  secar · 18:30–20h ler pai rico pai pobre · 20h fazer um resumo · 21h–23h ler o livro de
  mormom · 23h tomar meu remedio / dormir.
- **Sexta**: acorda 10h, café, remédio, horti fruti, almoço, inglês 15h–17:30, louça, leitura,
  resumo, Livro de Mórmon, "planejar/tomar remedio/domir" às 23h. Diário: "lavar louça - não
  fiz-pq saiu do meu horario".
- **Sábado**: dia doméstico (lençóis, sala, guarda-roupa) + leitura, resumo e séries.
- **Domingo**: 8h "Acordar e se preparar para ir à Igreja"; blocos mesclados **vazios** das 10h
  às 12:30 e das 13h às 15:30 (tempo reservado sem título).

### 1.6 O que a planilha revela sobre o método

1. **Blocos de tempo** de duração variável: mesclar = estender a atividade.
2. **Sempre um plano B** ao lado. A estrutura inteira — planejamento diário com horários, planos
   alternativos, indicadores, compromissos, "dupla" — vem do planejador missionário
   (*Pregar Meu Evangelho*).
3. **Reflexão diária**: registrar o que não foi feito e o motivo.
4. **Semanal**: foco (compromissos), metas e planos, **indicadores** (meta mensal/semanal ×
   realizado), **adiados com prazo**, metas pessoais/da dupla e a **lista de tarefas
   O quê / Como / Quando / Com quem** alimentada pelos compromissos.
5. **Rotina** repetida e **uma planilha nova por semana**.
6. Datas, mês e indicadores preenchidos **à mão** → é o que o app automatiza.

---

## Parte 2 — O app

### 2.1 Princípios

- **Fiel**: mesmas seções, **mesmos rótulos (texto exato)**, mesma ordem, os mesmos 30 horários,
  o mesmo esquema de dois painéis, moldura escura + folhas claras + faixas de cabeçalho. O
  tratamento tipográfico pode mudar; o texto dos rótulos, não.
- **Automatiza o manual**: datas e mês, contagem dos indicadores, espelhamento
  compromissos → tarefas, aplicação da rotina, adiados passando para a semana seguinte.
- **Local-first, sem login**: dados no aparelho (IndexedDB), offline (PWA), backup em JSON,
  exportação `.xlsx` no layout original e importação das planilhas existentes.
- **Não parecer feito por IA**: direção de design "Caderno Aberto" — a faixa escura que separava
  os dois painéis virou a lombada; as abas viraram divisórias na borda; a fita marcadora é o
  único acento de cor.

### 2.2 Navegação

Unidade = a semana (segunda → domingo). Cabeçalho com nome de quem planeja, intervalo da semana,
‹ › e **Hoje**. Abas: `Metas` · `Seg`…`Dom` (com o dia do mês, hoje marcado) · `Panorama` ·
`Diário`. Rotas: `/semana/[segunda-ISO]/metas`, `/…/[dia]`, `/…/panorama`, `/…/diario`
(com `#semana`, `#mes` ou `#tudo` escolhendo a leitura).
Atalhos: `[` `]` trocam de dia, `H` vai para hoje, `Ctrl+Z`/`Ctrl+Shift+Z` desfazem/refazem.

**O dia do planner vai das 04h às 04h.** Quem escreve depois da meia-noite ainda está no dia que
começou: à 01h de sábado, "Hoje", a linha do agora, a abertura do app e o diário são os da sexta.
A data só é calculada no aparelho (o servidor roda em UTC, e no primeiro desenho ela ainda não
existe) — senão a página chegaria pronta com outro dia.

### 2.3 Página de dia

`Mês:` e `Dia:` automáticos, com um **título do dia** opcional escrito à mão logo abaixo
("batismo do Pedro"); grade das **24 horas do dia do planner**, das 04h às 04h; colunas
`Planejamento Diário` e `Planejamento Alternativo`. Arrastar cria bloco (= mesclar), alças
redimensionam, arrastar o corpo move (inclusive entre colunas), `Enter` edita, setas movem,
`Shift`+setas esticam. Estados: **feito**, **não fiz** (pede o motivo e escreve a linha no diário)
e **adiado** (abre pendência na semana). Linha do **agora** no dia em curso, e ao abrir a grade
rola até ele. Tintas de categoria opcionais. Rotina: salvar o dia como rotina, aplicar, copiar
para outro dia, limpar (o que se repete fica). Ao lado, **Anotações / Diário**.

Réguas: "como na planilha" = as 30 faixas originais no meio (meia em meia das 9h às 21h) e o
resto de hora em hora, 36 no total; as outras duas cobrem 04h–04h de meia em meia (48) ou de hora
em hora (24).

### 2.3.1 Compromissos que se repetem

Um bloco vira série pelo botão **Repetir** da barra: todo dia / toda semana (nos dias escolhidos) /
todo mês (no dia N ou no 1º…último dia-da-semana), a cada N, com fim opcional. O diálogo mostra as
**próximas quatro datas** antes de confirmar.

- As ocorrências **não são gravadas**: cada dia é montado na hora (ver 3.3). Mudar a série muda os
  dias seguintes de uma vez.
- **Editar um dia só** é editar o bloco na grade daquele dia: horário, texto, tinta e a marca
  ficam só ali; o resto continua vindo da série.
- **Apagar** (Delete) pula só aquele dia, com aviso e desfazer; o que não aparece fica listado em
  *Fora deste dia*, com "trazer de volta" (também quando o horário está ocupado).
- **Deste dia em diante** guarda uma versão nova: o passado fica como foi.
- **Parar de repetir a partir deste dia** encerra a série sem apagar o que já aconteceu.

### 2.3.2 Diário (releitura)

A divisória `Diário` relê o que foi escrito nas páginas "Anotações / Diário" — nada é copiado, o
compilado é montado na hora.

- **Semana**: os sete dias passados a limpo (dia, data, título e texto), as linhas "não fiz" com o
  motivo e os adiados reunidos, e ao pé os compromissos da semana. Ao lado, a folha
  **Avaliação da semana**. Imprime em A4 retrato e baixa em `.txt`.
- **Mês**: as semanas do mês (regra da quinta-feira) como capítulos, a avaliação abrindo cada um e
  os dias em linhas que abrem ao toque.
- **Tudo**: sumário por mês em linhas de índice e **busca** que ignora acentos e maiúsculas, no
  título, no diário e na avaliação.
- **A fita**: quando a semana fecha (o domingo tem registro, ou já é segunda) e ainda não foi
  relida, a divisória ganha a ponta da fita e Metas mostra uma linha. Abrir a releitura apaga a
  fita em todos os aparelhos. Nunca acumula e nunca notifica.

### 2.4 Página de metas

Na ordem da planilha: cabeçalho (Mês / Primeira Semana / Última Semana, automáticos e
editáveis); `Compromissos para nos concentrar` (≥13 linhas, com estado aberto → realizado →
adiado) | `Metas e Planos` (≥13); `Indicadores` com meta mensal e semanal digitadas (fundo de
meta) e realizados contados, com régua de progresso; `Compromissos Adiados` + `Prazo para
cumprir` (≥4 linhas, atrasado em destaque, herança automática da semana anterior);
`Outras Metas Pessoais ou da Dupla` (≥3). À direita, `Anotações - Lista de tarefas` com
`O quê? / Como? / Quando? / Com quem?` (≥27 linhas) e os compromissos espelhados no topo, sem
nunca mostrar "0".

### 2.5 Panorama

Os 7 dias em miniatura na mesma régua de horários, com os compromissos, os adiados e o diário da
semana ao lado. Clicar num bloco abre o dia.

### 2.6 Planilha ↔ app

- **Exportar `.xlsx`**: 8 abas com os mesmos nomes, larguras, mesclagens, moldura #333F50,
  faixas #D0CECE, metas #F2F2F2, bordas finas, Calibri 11 (22 para bloco grande com texto
  curto), paisagem com `fitToPage`. Nome do arquivo no padrão do usuário
  (`seg_4Mai_dom_10Mai_Rani.xlsx`). A aba de um dia nasce com as 30 linhas originais e ganha
  linhas **só quando o dia precisa**: 4h–6h e 1h–3h quando há bloco ali, e uma divisão a mais
  quando um bloco começa ou termina no meio de uma linha (sem isso, dois blocos que começassem na
  mesma linha disputavam a célula e um sumia). Os compromissos que se repetem saem como blocos, o
  título do dia vai junto do `Dia:`, e o diário que passa das linhas disponíveis vai inteiro para
  a última célula.
- **Importar `.xlsx`**: lê tanto essa exportação quanto os arquivos originais. Os horários saem do
  **rótulo da coluna B** (texto, número de hora do Excel ou data de 1899 lida em UTC), e não de um
  índice fixo; mesclagens de C:G e H:K viram blocos, a coluna N vira o diário, a aba de metas
  preenche todas as seções e o "0" das fórmulas é ignorado. Ao entrar, a semana **junta** em vez de
  substituir: títulos, pulos e a avaliação ficam, e um bloco igual a uma ocorrência volta como a
  própria ocorrência. Sem data em "Dia:", a semana é a que estiver aberta (com aviso).
- **Backup** JSON, **`.txt`** do diário e **impressão**: A4 paisagem no planner, A4 retrato no
  Diário.

### 2.7 Sincronismo entre aparelhos

Sem conta: o pareamento é por **chave** (160 bits, alfabeto sem letras ambíguas, em grupos de
quatro). O servidor guarda o planner sob a **impressão** SHA-256 da chave — nunca a chave. Isso
impede que quem vê o banco grave no planner de alguém ou saiba de quem ele é, mas **não esconde o
conteúdo**: o planner fica em `jsonb` legível. Cifrar no aparelho com uma chave derivada da chave
de pareamento (AES-GCM) é o próximo passo, e é pré-requisito para tratar o diário como privado no
servidor.

Mesclagem por item, não por arquivo: cada entidade tem `atualizadoEm` e cada remoção deixa uma
lápide (`removidos: id → quando`). O carimbo é posto num lugar só (`src/lib/sincronia/carimbo.ts`),
comparando o planner antes e depois de cada edição — o domínio segue puro e sem relógio. Regras:

- entre duas versões da mesma coisa vence a de carimbo mais novo; empate com conteúdo diferente é
  desempatado do mesmo jeito nos dois aparelhos (nunca "fica com o local", que não converge);
- uma lápide só apaga se for mais nova que a última edição do item (assim, reescrever depois de
  apagar traz o item de volta); lápides com mais de 60 dias são podadas, **menos** as de ocorrência
  de recorrência (id determinístico: se expirassem, uma edição velha voltaria);
- o carimbo nunca anda para trás numa mesma coisa (é no mínimo um a mais que o anterior e que a
  lápide dela): num aparelho com o relógio atrasado, reescrever depois de apagar ainda vence;
- cada nível parte dos **dois lados**, então um campo que esta versão não conhece passa intacto;
- a série tem carimbo **por versão**, e `ate` e "apagada" têm o seu: "mudar de outubro em diante"
  num aparelho e "parar em dezembro" no outro somam, em vez de um apagar o outro.

Gravação com versão otimista: o aparelho manda a versão que leu; se o servidor já estiver à
frente, responde 409 com o conteúdo atual e o navegador mescla e tenta de novo (até 3 vezes).
Buscar manda também a versão que o aparelho já tem: sem novidade, o servidor responde
`{ inalterado: true }` em vez do planner inteiro. O planner carrega `versaoEsquema`; o servidor
recusa com **426** gravar um esquema mais velho do que o guardado — é o que impede um aparelho com
o app desatualizado (que não conhece os campos novos) de podá-los no servidor antes de se atualizar.
Gatilhos: ao abrir, ao voltar o foco, quando a rede volta, a cada 20 s e 2,5 s depois de cada
edição. O que a pessoa digita **durante** a rodada não se perde: o resultado é juntado de novo com
o planner do momento. O estado aparece na barra do app (sincronizado / sincronizando / sem rede /
parada).

### 2.8 Ajustes

Nome de quem planeja · rótulo da dupla · régua de horários (como na planilha / meia em meia /
de hora em hora, todas cobrindo as 24h do dia do planner) · **tamanho da letra (80%–180%, escala
tudo junto)** · tema (sistema / claro / escuro) · sincronismo entre aparelhos (chave, com o aviso
de que o conteúdo ainda vai legível ao servidor) · exportar-importar planilha · imprimir · backup
(com o aviso de que leva o diário em texto aberto) · versão.

### 2.9 Versão e atualização

`src/lib/versao.ts` com `VERSAO` semver + comparação numérica testada; `/api/versao` dinâmica
sem cache; `VerificadorDeVersao` consulta ao abrir, ao focar, ao voltar a ficar visível e a cada
5 min — se o servidor estiver à frente, limpa o cache do PWA e recarrega, com guarda de sessão
contra laço. **Mexeu no código, sobe a versão** aqui e no `package.json`: é o número que dispara a
atualização nos aparelhos (e, desde a 1.2.0, `versaoEsquema` é o que protege os dados enquanto um
aparelho ainda não se atualizou).

### 2.10 O que ainda não existe

- **Compartilhar compromisso com outra pessoa** (a dupla). Hoje o sincronismo é só entre os
  aparelhos de quem tem a mesma chave: quem entra com a chave vê o planner inteiro, diário
  incluído. O caminho desenhado é um segundo documento — só dos compromissos combinados —, com uma
  **chave da dupla** própria, impressão `iplanner-dupla:` (nunca a mesma da chave pessoal) e a
  mesma rota de sincronia; a recorrência já é uma entidade autocontida e mantém o id ao ser
  compartilhada, então pulos, edições de um dia e marcas continuam pessoais de cada lado.
- **Cifrar no aparelho** antes de enviar (ver 2.7).
- Resumo do diário por IA, notificações e qualquer envio do texto para fora do aparelho.

---

## Parte 3 — Modelo de dados e regras

### 3.1 Stack

Next.js 16 (App Router) + TypeScript + Tailwind v4 (base; o tema é CSS próprio em
`src/app/globals.css`) · zustand + idb-keyval · date-fns (pt-BR) · exceljs (sob demanda) ·
Vitest · playwright-core com o Edge do sistema para conferências visuais e de interação.

### 3.2 Tipos (resumo)

```ts
type DataISO = string;   // "2020-05-07"
type SemanaId = string;  // a segunda-feira: "2020-05-04"
type MesId = string;     // "2020-05"
type Minutos = number;   // desde 00:00 da data; o dia vai de 240 (04h) a 1680 (04h do dia seguinte)

interface Bloco { id; faixa: "diario" | "alternativo"; inicio: Minutos; fim: Minutos;
  texto: string; estado?: "feito" | "nao-feito" | "adiado"; motivo?: string; tinta?: Tinta;
  // ocorrência de uma série: id `${recorrencia}@${data}`, e o que foi mudado só neste dia
  recorrenciaId?: string; sobrescreve?: { horario?: true; texto?: true; tinta?: true } }
interface Dia { data: DataISO; blocos: Bloco[]; diario: string; titulo?: string;
  rotinaAplicada?: boolean; pulos?: Record<string, { ativo: boolean; em?: Carimbo }> }
interface Semana { id; cabecalho; compromissos; metasEPlanos; metaSemanal; adiados;
  outrasMetas; tarefas; avaliacao?: string; dias: Record<DataISO, Dia> }
interface VersaoDaRecorrencia { id: DataISO; desde: DataISO; faixa; inicio; fim; texto; tinta?;
  regra: RegraDeRepeticao }        // unica | diaria | semanal | mensal (dia ou posição)
interface Recorrencia { id; versoes: VersaoDaRecorrencia[]; ate?: DataISO | null;
  apagada?: boolean; removidos?: Record<DataISO, Carimbo> }
interface Planner { versaoEsquema: number; perfil; ajustes; rotina; metasMensais; semanas;
  recorrencias?: Recorrencia[]; diarioRelidoAte?: SemanaId }
```

Os tipos completos estão em `src/lib/dominio/tipos.ts`. `versaoEsquema` é **2** desde a 1.2.0
(título do dia, avaliação, recorrências e dia de 24h).

### 3.3 Regras

- Horários guardados em **minutos**, não em índice de linha: trocar a régua não perde bloco.
- **O dia efetivo** (`src/lib/dominio/recorrencias.ts`) é o que a tela, o Panorama, o Diário e a
  exportação leem: os blocos gravados do dia mais uma ocorrência por recorrência que acontece
  nele. Uma ocorrência some do dia quando foi pulada, quando já existe um bloco gravado no mesmo
  horário (o gravado vence) ou quando outra série chegou antes — e nesses casos ela aparece em
  *Fora deste dia*. A ordem entre séries é a mesma em todos os aparelhos (primeira data, depois id).
- Toda edição de bloco passa por `atualizarDiaEfetivo`: as funções puras de sempre rodam sobre o
  dia efetivo e o resultado é decomposto — grava-se só a marca e os campos mudados naquele dia;
  voltar ao que a série diz apaga o registro do dia.
- **Desfazer** não volta a uma foto do planner: o histórico guarda passos (antes, depois) e o
  Ctrl+Z aplica o inverso **sobre o planner de agora** (`src/lib/estado/reverter.ts`). O que chegou
  de outro aparelho no meio do caminho fica; carimbos e lápides são recalculados depois.
- **Mês de uma semana = mês da quinta-feira** (regra ISO), para a semana que atravessa a virada
  contar uma vez só e a soma mensal fechar.
- Realizados da semana = compromissos realizados; adiados = compromissos adiados + blocos
  marcados como adiados naquela semana.
- Ao abrir uma semana pela primeira vez: cria os 7 dias, aplica a rotina nos dias intocados (sem
  cobrir um compromisso que se repete) e herda os adiados não resolvidos da semana anterior mais
  recente. Os blocos de rotina e os adiados herdados têm **id derivado da data**, não do acaso:
  dois aparelhos que abrem a mesma semana antes de sincronizar criam a mesma coisa, e a junção não
  duplica.
- Blocos da mesma coluna nunca se sobrepõem: mover ou redimensionar apara no vizinho.
- Desfazer/refazer com ≥100 passos; edições de texto seguidas contam como um passo só.
- Persistência com gravação adiada; sair da página força a gravação pendente.
