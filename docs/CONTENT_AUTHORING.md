# Once Upon a Word · Manual de produção de capítulos

**Instrução para o agente editorial · Contrato v1 · Português do Brasil e inglês**

Você prepara a edição de leitura de **um capítulo por vez** para a autora da história. Entregue os arquivos de conteúdo e as alterações de índice que o proprietário pode instalar manualmente. Preserve a voz da autora, inclusive quando simplificar o inglês. Este manual contém o formato necessário para trabalhar mesmo em um chat sem acesso ao projeto.

## 1. Comece pelo material recebido

1. Identifique o capítulo pelo número ou cabeçalho fornecido. Para a obra pessoal deste projeto, use o identificador técnico `fanfic`. Se só houver número, o título exibido pode ser “Capítulo 1”, por exemplo. Se faltar o número, faça o mapa e as traduções em rascunho e peça o número antes de nomear os arquivos definitivos. Use o título da obra fornecido pelo proprietário. Para o primeiro índice privado sem título informado, use “Obra sem título (provisório)”.
2. Leia o capítulo inteiro antes de cortar a primeira página. Considere ponto de vista, sequência temporal, vozes, ambiguidades e revelações. Se recebeu o Word inteiro, trabalhe entre o início do capítulo pedido e o início do seguinte. Confira os limites pelo texto e pelos títulos, mesmo que o arquivo não use estilos de cabeçalho.
3. Numere os parágrafos narrativos da fonte em um mapa privado (`§001`, `§002` etc.). Registre separadores de cena, diálogo, itálicos, notas, epígrafes, legendas e pontos de inserção das ilustrações. Em cada revisão use o capítulo e o mapa anteriores, quando fornecidos. Se só recebeu texto simples, indique que a conferência de itálicos e imagens da fonte fica pendente.
4. Mantenha notas e dúvidas no relatório privado. Uma nota autoral aprovada pode ir no campo opcional `authorNotes` do capítulo. Epígrafes musicais ficam no relatório como referência de título e autoria, sem transcrição ou narração de letras. Não infira autorização para publicar por ter recebido o capítulo ou uma imagem.
5. Consulte a terminologia e os arquivos de índice existentes quando disponíveis. Com apenas este manual e o capítulo, entregue os acréscimos exatos aos índices e à terminologia. Nunca substitua um índice existente por uma versão construída de memória.

## 2. Faça o mapa antes de traduzir

Um **bloco** é a menor unidade de sentido à qual a leitora retorna ao trocar de nível. Comece com um parágrafo narrativo por bloco. Separe mudanças de interlocutor. Preserve uma fala junto da indicação de quem falou, quando essa indicação é necessária para entendê-la. Parágrafos curtos e contíguos da mesma ação podem compartilhar um bloco. Um parágrafo longo pode ocupar dois blocos em uma pausa natural. Nesse caso, anote as palavras de início e fim de cada trecho no mapa. Conserve a pontuação, a ordem e as quebras internas relevantes do original. Dentro de `originalPt`, uma quebra de parágrafo é representada por `\n\n` em JSON.

Uma **página** reúne uma cena curta ou um movimento coerente de uma cena. Use como referência 3–8 blocos e 80–160 palavras em inglês simples. A versão integral pode chegar a 150–300 palavras. Uma resposta isolada, uma revelação ou um fecho podem justificar menos texto. Faça a quebra antes de uma troca de tempo, lugar ou foco, ou depois de uma ação resolvida. Se a versão integral ficar longa, ajuste a quebra nas três versões em conjunto. A página é editorial e pode rolar no celular.

Antes de adaptar, preencha uma linha por bloco no relatório de trabalho. Exemplo de mapa privado:

| Fonte | Página / bloco | Função e decisão |
| --- | --- | --- |
| §001 | p001 / b001 | Localizar a janela do outro lado da praça |
| §002 | p001 / b002 | Manter juntos o gesto e a resposta da luz |
| §003 | p002 / b003 | Revelar o significado do sinal depois da virada |

Confira que cada trecho narrativo aparece **exatamente uma vez** na sequência de `originalPt`. Ao concatenar os blocos, compare com a fonte, tolerando apenas espaços ou quebras introduzidos pela divisão. Confira também itálicos, travessões, aspas e trocas de voz. Registre em separado qualquer exclusão editorial, como uma nota de rodapé.

**IDs e ordem.** Capítulo 1 usa `ch-001`. Páginas começam em `p001`, blocos em `b001`, ilustrações em `i001` e frases em `s01`. O bloco é único no capítulo inteiro. A ilustração é única dentro da página. A frase é única dentro de um nível de um bloco. As listas JSON definem a ordem de leitura. Uma página inserida depois de publicada recebe o próximo ID livre e entra no lugar correto da lista. Preserve os IDs existentes e nunca reaproveite o ID de um trecho removido. Em lotes, reserve antes todos os IDs de páginas e blocos e entregue ao fim **um único JSON de capítulo**, mesmo que os rascunhos tenham sido produzidos página a página.

## 3. Edite cada bloco nas três versões

| Chave | Rótulo | Tratamento |
| --- | --- | --- |
| `simple` | Inglês simples | Vocabulário frequente, conectivos claros, frases em geral de 5–15 palavras. Divida períodos quando isso facilitar a leitura. Preserve dúvidas, motivação e implicações importantes. |
| `intermediate` | Intermediário | Preserve mais ritmo e expressividade. Use subordinação e vocabulário cotidiano ou literário quando a cena pedir. |
| `literal` | Tradução integral | Faça tradução literária integral e idiomática. Preserve escolhas de voz, imagens, ambiguidade, tensão e humor. |

Ao revisar o inglês simples, leia como alguém que conhece poucas palavras. Verifique a frequência do vocabulário, a ordem das orações e se os pronomes têm referente claro. Uma frase curta como “She recoiled.” ainda pode exigir mais ajuda que “She moved back.” Escolha a formulação que preserve o gesto e sua intensidade no contexto. Conserve o impacto emocional, a cadência, as ambiguidades e os motivos de cada personagem. Mantenha isolado o parágrafo que a autora usou como pausa ou revelação, inclusive quando ele couber na página anterior.

Escreva as três versões a partir do mesmo `originalPt`. Conserve os acontecimentos e as intenções em todas elas. A quantidade de frases pode variar. Em cada frase, `text` é o inglês e `pt` é a tradução **daquela frase inglesa**. Por exemplo, “Its light was still on.” admite “Sua luz ainda estava acesa.” mesmo quando o parágrafo original mencionava também a biblioteca do outro lado da praça. O original integral permanece acessível em `originalPt`.

Registre os nomes, lugares e escolhas recorrentes em `terminology.json`. Mantenha o nome original quando a forma inglesa estiver em dúvida. Marque a decisão `provisional` e explique a dúvida no relatório. Só use `approved` para escolhas confirmadas. Não corrija nomes nem acrescente explicações à voz da autora.

## 4. Monte o JSON do capítulo

Produza JSON UTF-8 sem comentários, cercas Markdown, vírgulas finais ou campos inventados. Campos de texto são texto puro. Conserve pontuação e espaços internos. Remova espaços externos em `sentences[].text`. O leitor junta as frases com um espaço. O exemplo completo abaixo representa uma página curta de demonstração. Aplique a mesma estrutura a cada página e bloco.

```json
{
  "schemaVersion": 1,
  "bookId": "demo",
  "id": "ch-001",
  "number": 1,
  "title": "Dois clarões",
  "contentRevision": 1,
  "pages": [
    {
      "id": "p001",
      "illustrations": [],
      "audio": {},
      "blocks": [
        {
          "id": "b001",
          "originalPt": "Do outro lado da praça, a luz da biblioteca ainda estava acesa.",
          "versions": {
            "simple": {
              "sentences": [
                {"id":"s01","text":"The library was across the square.","pt":"A biblioteca ficava do outro lado da praça."},
                {"id":"s02","text":"Its light was still on.","pt":"Sua luz ainda estava acesa."}
              ],
              "glossary": [
                {"sentenceId":"s02","surface":"still on","occurrence":1,"pt":"ainda acesa"}
              ]
            },
            "intermediate": {
              "sentences": [
                {"id":"s01","text":"Across the square, the library light was still on.","pt":"Do outro lado da praça, a luz da biblioteca continuava acesa."}
              ],
              "glossary": []
            },
            "literal": {
              "sentences": [
                {"id":"s01","text":"Across the square, the library light was still burning.","pt":"Do outro lado da praça, a luz da biblioteca ainda ardia."}
              ],
              "glossary": [
                {"sentenceId":"s01","surface":"still burning","occurrence":1,"pt":"ainda acesa"}
              ]
            }
          }
        }
      ]
    }
  ]
}
```

**Itálicos.** Guarde o texto base sem marcação. No bloco, use o campo opcional `originalEmphasis`. Em uma frase, use `emphasis` para `text` e `ptEmphasis` para `pt`. Cada campo é uma lista de intervalos ordenados, sem sobreposição. Em “Duas vezes.”, `[{"start":0,"end":10}]` destaca “Duas vezes”, deixando o ponto de fora. Calcule os intervalos no texto final de cada idioma. Os índices seguem unidades UTF-16 do JavaScript, com início inclusivo e fim exclusivo. Use `text.slice(start,end)` para conferir a seleção. Não aplique tags HTML ao texto nem conte aspas e escapes da representação JSON.

## 5. Anote as palavras que precisam de ajuda

No nível simples, revise cada bloco pensando em uma leitora iniciante. Inclua também verbos de ação, objetos cotidianos, preposições e expressões de tempo quando forem necessários para acompanhar a cena. Em “Its light was still on”, podem merecer ajuda tanto “light” (luz) quanto “still on” (ainda acesa). Releia o trecho com as ajudas preparadas para conferir se alguém com vocabulário limitado consegue reconstruir o que aconteceu.

Cada versão tem sua própria lista `glossary`. Priorize expressões idiomáticas, phrasal verbs, termos do universo da obra, palavras cotidianas pouco transparentes e palavras com sentidos diferentes na cena. Copie literalmente a forma presente na frase, inclusive maiúsculas, acentos, apóstrofos ou hífens. Em `pt`, dê o sentido naquele contexto. São opcionais `lemma`, `example` em inglês e `examplePt` quando existir exemplo.

Localize a ocorrência por `sentenceId`, `surface` e `occurrence` (1, 2, …). A contagem é de correspondências exatas, não sobrepostas, da esquerda para a direita na frase indicada. Quando houver uma coincidência dentro de palavra maior, prefira os offsets do termo inteiro. Também é válido entregar `start` e `end` UTF-16 juntos. Se usar os dois métodos, devem apontar para a mesma fatia. Exemplo para **“She left the letter on the left.”**:

```json
[
  {"sentenceId":"s01","surface":"left","occurrence":1,"pt":"deixou"},
  {"sentenceId":"s01","surface":"left","occurrence":2,"pt":"esquerda"},
  {"sentenceId":"s01","surface":"on the left","occurrence":1,"pt":"à esquerda"}
]
```

**O que o leitor fará com essas anotações.** Um toque pode localizar a expressão e a palavra naquela ocorrência. A ajuda prioriza a expressão anotada e permite consultar a palavra quando as duas se aplicam. A tradução do bloco reúne o `pt` das frases do nível atual. Uma seleção exata recebe sua tradução anotada. Frases completas selecionadas usam os respectivos `pt` em ordem. Para uma seleção parcial sem anotação, o painel identifica a ajuda como “Tradução da frase completa”. Se atravessar frases, usa só as frases atingidas. O comando de pronúncia lê o inglês que a leitora selecionou, mesmo quando só existe tradução da frase inteira.

O agente entrega texto e âncoras. O leitor mapeia a seleção nativa por página, bloco, nível, frase e offsets locais, preservando a seleção antes de abrir o painel. O destaque temporário da seleção é independente do itálico autoral e do acompanhamento do áudio. As ações “Ouvir frase” e “Traduzir frase” também devem funcionar por teclado, sem converter as palavras em uma sequência de botões.

## 6. Associe as ilustrações da autora

1. No Word, localize a figura e seu parágrafo de ancoragem. Ao extrair de OOXML, siga a referência do desenho em `word/document.xml`, resolva o identificador em `word/_rels/document.xml.rels` e localize a mídia correspondente. A ordem dos arquivos `image1`, `image2` etc. não define a página editorial. Confira visualmente os desenhos flutuantes e o texto adjacente.
2. Registre no relatório a origem, o trecho correspondente, a página de destino e a posição da imagem. Prefira o desenho da autora quando disponível. Preserve proporção, composição e assinatura. Guarde o original em privado e exporte a cópia para WebP, em geral com até cerca de 1200 px no maior lado, verificando a legibilidade dos detalhes.
3. Para uma imagem específica de uma página, use o nome `ch-001-p002.webp` para `i001` e `ch-001-p002-i002.webp` para `i002`. Uma imagem compartilhada usa um único nome estável com o prefixo do capítulo, como `ch-002-art-01.webp`. Aponte todas as ocorrências para o mesmo arquivo em `illustrations/`. Os IDs `i001`, `i002` e seguintes são únicos dentro de cada página. Em `alt`, descreva em português o que é visível naquele ponto da leitura, seguindo a intenção editorial da autora.
4. Use `placement: "before"` para abrir a página. Use `placement: "afterBlock"` e `afterBlockId` para colocar a arte depois de um bloco existente. Exemplo de **item** de `illustrations` para a página 2:

```json
{"id":"i001","src":"../illustrations/ch-001-p002.webp","alt":"Dois reflexos na vidraça da biblioteca.","placement":"afterBlock","afterBlockId":"b003"}
```

Se você recebeu só o texto ou se a imagem ainda não foi aprovada, entregue `illustrations: []` para a página sem mídia. No relatório, indique se ela dispensa ilustração, se existe arte da autora a recuperar, ou se há uma proposta de nova ilustração. Para uma proposta, entregue nome reservado, pasta, posição, alt provisório e um prompt com ação visível, enquadramento, referências aprovadas e detalhes que antecipariam a cena seguinte. Uma proposta só vira referência no JSON após existir o WebP conferido. O avatar do perfil pertence à interface.

### Inserção local pelo terminal

Na raiz do projeto, execute `npm ci` para instalar a ferramenta de conversão. No Windows, por exemplo:

```powershell
npm.cmd run illustration:add -- "D:\Imagens\janela.png" --chapter content/books/fanfic/chapters/ch-001.json --page p002 --alt "Dois reflexos na vidraça." --after-block b003
```

Use o caminho do JSON do capítulo em `--chapter`, o ID da página em `--page` e uma descrição em `--alt`. A posição padrão de uma imagem nova é antes do primeiro bloco. Use `--after-block` com um bloco da página para inserir a imagem depois dele, ou `--before` para colocá-la no início.

A conversão mantém a proporção e reduz apenas imagens cujo lado maior excede 1200 px. O WebP usa qualidade 90 por padrão. Use `--quality` com um inteiro de 1 a 100 para ajustar. A primeira ilustração recebe um nome como `ch-001-p002.webp`. As seguintes ganham o sufixo do ID, como `ch-001-p002-i002.webp`.

Para trocar uma ilustração, use `--replace i001` e digite `SIM` quando o terminal pedir confirmação. Se omitir a posição nessa operação, o comando usa a posição existente. O comando incrementa as revisões do capítulo e do livro e valida o catálogo correspondente, inclusive quando o capítulo pertence a uma árvore privada.

Para autorizar que uma ilustração apareça no seletor **Páginas ilustradas**, acrescente `"preview": true` ao item de `illustrations` daquela página. A marca vale para aquela ocorrência, inclusive em imagens reutilizadas. Se a página não tiver uma imagem aprovada para prévia, o seletor mostra apenas seu número. Preserve a ordem editorial do array `pages`.

## 7. Prepare o inglês para ouvir

Entregue o texto por página e nível. O proprietário pode produzir os MP3 depois, seguindo o [guia de geração local](AUDIO_GENERATION.md). O gerador preenche os quatro campos da faixa e atualiza as revisões do capítulo e do livro. O alinhamento é feito sobre o MP3 final. Toda faixa entregue como narração concluída deve trazer uma marca medida para cada bloco da página naquele nível.

A unidade de narração é **página + nível**. O texto exato do MP3 vem de `blocks[].versions[nivel].sentences[].text`, na ordem do capítulo. Junte frases de um bloco com um espaço ASCII e blocos com duas quebras LF. Use UTF-8 sem BOM nem quebra final. Mantenha aspas, apóstrofos e pontuação. A narração inclui só o inglês narrativo da versão escolhida. Preserve notas, alt, glossário e traduções fora da faixa.

Para obter o texto e o hash reais a partir do JSON local:

```sh
npm run audio:text -- content/books/demo/chapters/ch-001.json p001 simple
```

A saída contém `text` e `textHash`. As quebras que aparecem como `\n\n` na saída JSON representam dois caracteres LF no texto decodificado. O hash é SHA-256 desse texto, prefixado por `sha256:` e seguido de 64 dígitos hexadecimais minúsculos. Identifica o roteiro. Confira por escuta se o arquivo corresponde ao roteiro, se a voz pronuncia corretamente nomes próprios e se há cortes. Registre a voz e o provedor realmente usados. Escolha a voz com a leitora. Para áudio produzido a partir de um léxico de pronúncia, guarde a configuração de produção em privado.

**Sem gravação entregue**, use `audio: {}`. Se só existir áudio de `simple`, inclua só essa chave. Cada faixa exige `src`, `voice`, `provider` e `textHash`. Exemplo de montagem para a página 2 e a versão simples, depois de verificar o arquivo:

```js
page.audio.simple = {
  src: "../audio/ch-001-p002-simple.mp3",
  voice: vozUsada,
  provider: provedorUsado,
  textHash: hashDoComando
};
```

**Sincronização e destaque.** Preencha `audio[nivel].cues` com uma entrada por bloco, usando os IDs e a ordem de `pages[].blocks`. Cada entrada traz `blockId`, `startMs` inclusivo e `endMs` exclusivo. Use milissegundos inteiros desde o início do MP3 na velocidade original, com intervalos positivos, sem sobreposição e dentro da duração da faixa. Silêncios entre marcas são permitidos. A marca `{"blockId":"b003","startMs":0,"endMs":4200}` ilustra o formato. O schema v1 mantém `cues` opcional para preservar a leitura de rascunhos e capítulos antigos. Enquanto faltar uma medição, omita as marcas pendentes e registre a faixa no relatório.

**Pronúncia sob demanda.** Uma palavra, expressão, seleção ou frase pode ser lida pela voz inglesa do dispositivo a partir de seu texto. Não é preciso produzir clipes individuais. Ao ouvir uma palavra durante a narração da página, o leitor pausa o MP3, guarda a posição e pronuncia só a seleção. A retomada exige ação da leitora. Trocar nível, página ou capítulo encerra a fala anterior. A voz do dispositivo também atende à página sem MP3 e depende das vozes disponíveis. A leitura e a tradução funcionam mesmo sem voz.

**Ouvir bloco** usa `startMs` para buscar na faixa da página e continua a reprodução a partir dali, com a voz do MP3 e acesso à barra de progresso, à velocidade e aos saltos de 10 segundos. **Acompanhar texto** destaca o bloco correspondente à posição na faixa. A voz do dispositivo é a alternativa quando falta o arquivo ou a marca. Faça a medição e a conferência para cada nível separadamente. Incremente as revisões do capítulo e da obra ao acrescentar ou revisar marcas. [Procedimento de alinhamento](AUDIO_GENERATION.md#alinhar-os-blocos-ao-mp3-final)

Se mudar uma frase inglesa, refaça a faixa daquela página/nível ou retire temporariamente sua referência. Se regravar com outra voz ou velocidade, meça novamente as marcas mesmo que o texto e seu hash permaneçam iguais. Não declare um MP3, duração, hash ou sincronização que não tenha sido produzido e conferido.

## 8. Nomeie, instale e revise a entrega

Use barras normais, minúsculas e nomes sem espaços. Cada caminho dentro de um JSON é relativo **ao arquivo que o declara**. Esta é a estrutura para o primeiro capítulo da obra pessoal. Arquivos opcionais só precisam existir quando referenciados.

```text
content/
  library.json
  books/fanfic/
    book.json
    terminology.json
    cover.webp                          (opcional)
    chapters/ch-001.json
    illustrations/ch-001-p002.webp      (se a página 2 tiver imagem)
    audio/ch-001-p002-simple.mp3         (se houver gravação)
```

- **Primeiro livro.** Crie a pasta do livro e acrescente a `library.json` a entrada `{"id":"fanfic","path":"books/fanfic/book.json"}` na lista `books`. O catálogo é `{"schemaVersion":1,"books":[...]}`. Preserve os outros livros. Apenas a criação de livro exige alterar esse catálogo.
- **Índice da obra.** Um primeiro `book.json` tem a forma abaixo. Sem `terminology.json` pronto, omita o campo correspondente. São opcionais `author`, `description` e `cover` (caminho `cover.webp`).
- **Próximo capítulo.** Coloque o JSON e as mídias em suas pastas. Acrescente ao array `chapters` apenas o novo registro, em ordem numérica. O título precisa coincidir com o do capítulo. Incremente `book.contentRevision`. O capítulo novo começa em `contentRevision: 1`. Ao editar um existente, incremente a revisão dele e a do livro. Para repetir uma instalação, atualize a entrada com o mesmo ID uma única vez.
- **Terminologia.** Use, por exemplo, `{"schemaVersion":1,"bookId":"fanfic","terms":[{"pt":"Caos","en":"Caos","status":"provisional","note":"Conferir a forma inglesa com a autora."}]}`. São opcionais `note` e `pronunciation`. Entregue apenas a diferença se já houver termos aprovados.
- **Instalação privada.** O proprietário pode montar a mesma árvore em `private/content/` e validá-la ali. Use índices próprios nessa árvore. Guarde mapas, prompts e pendências fora de `content/`, por exemplo em `private/editorial/fanfic/ch-001.md`. A entrega local de um capítulo é independente da decisão de publicação.

```json
{
  "schemaVersion": 1,
  "id": "fanfic",
  "title": "Obra sem título (provisório)",
  "contentRevision": 1,
  "terminology": "terminology.json",
  "chapters": [
    {"id":"ch-001","title":"Capítulo 1","path":"chapters/ch-001.json"}
  ]
}
```

**Em um chat com ferramentas**, entregue os arquivos com esses nomes e caminhos. **Em um chat só de texto**, rotule cada arquivo pelo caminho exato e entregue seu conteúdo integral em um bloco copiável. Para que a instalação consista apenas em copiar arquivos, peça também a versão atual de `book.json` e de `terminology.json`, quando já existirem. Devolva-os completos com as alterações incorporadas, preservando todos os capítulos e termos anteriores. Se receber apenas o capítulo, entregue as entradas de índice à parte. Não use reticências no JSON final. Se o limite da sessão interromper o capítulo, entregue no relatório os IDs concluídos, a próxima página e os parágrafos restantes. Retome o mapa antes de montar o JSON instalável. Um lote incompleto permanece em rascunho.

**Aceite da entrega.** Entregue o mapa de cobertura por parágrafo, a lista de arquivos realmente produzidos, as propostas de mídia ainda pendentes, as mudanças de índices e terminologia e qualquer dúvida para a autora. Revise página a página os fatos, interlocutores, ordem, fluência das três versões, traduções e posição das artes. Verifique uma expressão repetida e um trecho parcial. Para cada faixa entregue como narração concluída, confira a cobertura das marcas, os pontos de entrada e a reprodução pelo botão **Ouvir bloco** no player.

No projeto, instale as dependências de desenvolvimento com `npm ci` e execute:

```sh
npm run validate:content
npm test
```

Para validar uma biblioteca privada separada, use `npm run validate:content -- private/content`. O diretório informado deve conter seu próprio `library.json`. O validador percorre os índices, schemas, âncoras, ênfases, referências de mídia, hash do roteiro e ordem das marcas. Revisão literária, correspondência visual, pronúncias e duração real do MP3 exigem conferência humana. Informe os resultados executados e identifique as verificações pendentes.

## Pedido para iniciar um novo chat

> Siga o manual Once Upon a Word v1 em anexo e prepare somente o capítulo que envio a seguir. Entregue primeiro o mapa de páginas e blocos. Trabalhe em lotes se necessário e, ao concluir o capítulo, entregue o JSON, as mídias disponíveis com seus caminhos, as entradas de índice e o relatório privado. Use as ilustrações da autora quando fornecidas. Registre separadamente toda mídia pendente. Preserve o texto original e mantenha a entrega local para revisão.
