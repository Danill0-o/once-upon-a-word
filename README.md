# Once Upon a Word

Biblioteca pessoal para ler ficção em inglês com apoio em português. A prévia local abre no perfil da leitora. Em **Abrir leitura**, escolha a obra, o capítulo e o nível, leia com tradução opcional e ouça a faixa disponível.

## Abrir a prévia

Com Node.js e npm, execute `npm run dev` nesta pasta e abra [o perfil](http://127.0.0.1:4173/once-upon-a-word/). Encerre com Ctrl+C. Esta etapa usa apenas módulos nativos do Node.js. A prévia usa o subcaminho previsto para uma futura hospedagem estática.

O perfil usa o retrato autorizado em `assets/profile/avatar.png`. O CSS enquadra o rosto em um círculo e preserva a imagem. A dedicatória pode ser editada em `index.html`.

## Roteiro por etapa

O [guia de geração de áudio](docs/AUDIO_GENERATION.md) orienta desde a criação do recurso Google Cloud até a escuta da primeira página. Para começar sem conta Google Cloud, rode `npm ci` e `npm run audio:generate -- content/books/demo/chapters/ch-001.json --page p001 --dry-run` com Node.js 22.13 ou superior.

Cada linha descreve uma entrega que pode ser implementada e verificada em uma sessão. A numeração A1–C2 subdivide as fases da [especificação de produto](docs/PRODUCT_SPEC.md).

| Etapa | Entrega | Como verificar |
| --- | --- | --- |
| 0 · Organização | Prévia do perfil com avatar, documentação e servidor local | Abrir o perfil no subcaminho e carregar o retrato |
| A1 · Conteúdo de demonstração | Schemas v1 de catálogo, livro e capítulo, terminologia e capítulo demonstrativo original de duas páginas | Rodar o validador e seus testes. Conferir IDs, três versões por bloco, traduções, âncoras e referências relativas |
| A2 · Biblioteca e leitor | Início com acesso ao perfil, catálogo, obra, sumário e páginas editoriais | Abrir o capítulo pelo catálogo, avançar e voltar, chegar ao fim e alternar o nível mantendo o bloco |
| A3 · Preferências e retomada | Tradução por bloco, original PT, temas, tamanho de letra e progresso local | Reabrir na posição salva. Conferir a leitura com armazenamento indisponível e testar a largura de 360 px |
| A4 · Ajuda contextual | Glossário por ocorrência, seleção de palavras e trechos e ajuda por frase | Verificar termos repetidos, expressões, seleção parcial, várias frases e operação por teclado |
| A5 · Áudio do leitor | Web Speech para palavra, frase e página, player MP3 opcional com retorno à voz do aparelho | Trocar de página ou nível durante o áudio e testar arquivo ausente e dispositivo sem voz |
| B1.1 · Instalação | Manifesto e ícones próprios | Conferir o manifesto no subcaminho e abrir pelo ícone no Android e no iPhone |
| B1.2 · Service worker | Escopo do app e atualização do cache | Conferir a atualização do app e do catálogo sem limpar dados |
| B2 · Capítulos offline | Download explícito, atualização e remoção de capítulos | Ler em modo avião após download e preservar a cópia anterior se uma atualização falhar |
| C1 · Produção de áudio | CLI de estimativa, um provedor escolhido após amostra e hash por versão de página | Rodar a simulação sem rede e detectar narração desatualizada após editar o texto |
| C2 · Áudio offline | Download de MP3 por nível e busca na faixa baixada | Ouvir e avançar no arquivo em modo avião, inclusive após reabrir |

## Ponto de retomada

**Páginas ilustradas** abre um seletor na ordem editorial. Só artes marcadas para prévia viram miniaturas. O comando local `npm run audio:align` planeja a cobertura, mede os MP3 e aplica o relatório revisado. No Chrome a 320 px, foram conferidos o carregamento sob demanda e a navegação para uma página inserida na ordem editorial. A aplicação do relatório foi repetida em uma cópia do capítulo para conferir que as revisões só avançam quando as marcas mudam. [Guia de alinhamento](docs/AUDIO_GENERATION.md#alinhar-os-blocos-ao-mp3-final)

O [roteiro de refinamento](docs/ROADMAP.md) registra as quatro fases. A transição curta ao folhear respeita a preferência por movimento reduzido. O botão **Aa** leva o foco ao painel ao abrir, e **Esc** fecha os ajustes. A narração usa a voz do MP3 e a pronúncia sob demanda escolhe automaticamente uma voz inglesa do dispositivo.

Abra **Audiolivro** no leitor ou **Ouvir audiolivro** no sumário. A tela reaproveita os MP3 do nível de leitura selecionado e abre pausada na posição salva. Depois de tocar em **Ouvir narração**, a reprodução segue pelas páginas do capítulo. Em **Pausar após**, escolha 15, 30, 45 ou 60 minutos. O prazo começa na seleção e vale enquanto a tela de audiolivro permanece aberta. **Voltar à leitura** abre a mesma página. Para escutar sem rede, baixe o capítulo com narração pelo sumário.

No leitor, **Ouvir bloco** posiciona o player no início daquele bloco, dentro do MP3 do nível escolhido. A narração segue a partir dali com a voz Gacrux, e a barra de progresso, a velocidade e os saltos de 10 segundos funcionam na faixa inteira. O padrão dos próximos capítulos narrados é medir e registrar uma marca `cues` para cada bloco em cada MP3 final. Os capítulos 1 e 2 já seguem esse padrão na versão local. Se a faixa ou a marca faltar, o botão usa a voz do dispositivo. Para usar as marcas com uma cópia offline antiga, baixe a revisão atualizada pelo sumário. [Guia de narração](docs/AUDIO_GENERATION.md#alinhar-os-blocos-ao-mp3-final)

O livro demonstrativo foi retirado do catálogo e do pacote do GitHub Pages. A amostra continua disponível no repositório para a documentação e os testes. No Chrome a 320 e 360 px, foram verificados o avanço automático, o temporizador, a retomada do MP3 e a reprodução de uma faixa baixada sem rede.

Ao tocar **Ouvir narração** no audiolivro, o aparelho pode mostrar o capítulo e a página nos controles de mídia. A tela bloqueada e os fones podem controlar reprodução, pausa, posição ou troca de página, conforme as ações disponíveis no sistema. O Chrome foi testado com ações simuladas, incluindo a troca de página e o temporizador. O próximo ponto de retomada é conferir esses controles e a continuidade com a tela bloqueada em Android e iPhone reais. [Guia da PWA](docs/PWA.md)

Os cartões da biblioteca mostram o último capítulo e a página consultada de cada obra iniciada. Quando o capítulo está disponível, o número é calculado pela ordem editorial e aparece com o total de páginas. Se a consulta falhar, o cartão pode mostrar o número registrado na última leitura. As capas próprias em SVG já aparecem na biblioteca e no sumário. O campo opcional `cover` do livro permite substituí-las por um WebP.

Na leitura, use **Favoritar página** para marcar a página inteira ou **Favoritar trecho** nas ações do bloco para voltar a um parágrafo específico. **Ver favoritos** reúne os dois tipos com uma prévia no nível atual. **Abrir trecho** leva o foco ao bloco salvo. Se o bloco mudar de página, o favorito o acompanha pelo ID editorial. Se for removido, o leitor oferece a página original quando ela ainda estiver disponível. Os marcadores ficam salvos no navegador e podem ser abertos sem rede quando o capítulo já estiver baixado.

Use **Comparar níveis** nas ações de um bloco para ver a versão que está lendo junto de outra versão do mesmo trecho. Escolha o segundo nível no painel. Ao fechar, a leitura continua no mesmo ponto e no nível original. No Chrome, foram verificados a abertura do favorito no bloco exato, o retorno do foco e da rolagem no celular e no desktop, e o uso dos dois recursos offline com um capítulo baixado.

As etapas **A1, A2, A3, A4 e A5** da Fase A estão implementadas com o novo design mobile-first de edição especial ("Edição Encantada de Valenda") em `index.html`, `reader.html`, `js/reader.mjs`, `js/glossary.mjs`, `js/storage.mjs`, `js/speech.mjs`, `js/audio-player.mjs` e `css/base.css`, mantendo total compatibilidade com o contrato JSON v1.

- **Identidade visual e leitura no celular:** frontispício dedicado com retrato e dedicatória em `index.html`, capas ilustradas em SVG artesanal dentro de `.book-monogram` na biblioteca e no sumário (`Meu Felizes para Nunca` com o arco, o coração dourado partido e as quatro pedras; `A janela da biblioteca` com a janela e os dois clarões), barra superior fixa em veludo escuro com barra de progresso do capítulo e acesso rápido a ajustes (`Aa`), barra compacta de leitura com chip `Tradução` e botões por ícone (Audiolivro, Favoritar página, Ver favoritos e Modo imersivo), botão compacto por ícone para download offline integrado a cada cartão do sumário, seletor dropdown de página sincronizado no topo e na navegação inferior para cada capítulo, arraste horizontal com retorno elástico e transição suave ao folhear (`js/page-swipe.mjs` e `js/reader.mjs`), ilustrações integradas à página com ampliação em `<dialog>`, e doca fixa de áudio com botão central de reprodução, troca rápida de velocidade (`0,75×` a `1,15×`), barra de progresso e escuta por bloco, frase ou seleção.
- **Capítulo 1 - Epílogo:** `content/books/fanfic/chapters/ch-001.json` (revisão 39) conta com as 9 ilustrações em WebP (`content/books/fanfic/illustrations/ch-001-p001.webp` a `p009.webp`) e as 27 faixas MP3 narradas (`content/books/fanfic/audio/ch-001-p001-*.mp3` a `p009-*.mp3`, voz `en-GB-Chirp3-HD-Gacrux`), validadas junto ao catálogo.
- **Contraste e acessibilidade:** auditoria automatizada em `tests/contrast.test.mjs` garante contraste WCAG AAA para o texto principal e WCAG AA para textos secundários, traduções, acentos e controles nos temas **Claro**, **Sépia** e **Escuro**.
- **Publicação no GitHub Pages.** O catálogo reúne os capítulos 1 e 2 de **Meu Felizes para Nunca**, com texto, ilustrações e narração. A biblioteca e o sumário exibem a capa ilustrada em SVG. O fluxo de publicação valida o catálogo, roda os testes e publica os arquivos estáticos do app. [Abrir a biblioteca](https://danill0-o.github.io/once-upon-a-word/reader.html)
- **Ideias de design:** as duas referências visuais anteriores seguem arquivadas em `private/design-references/`.

As oito etapas mobile estão implementadas. No Chrome, foram verificadas sete dimensões de tela, de 320 × 568 a 1024 × 768, com fonte de leitura de 28 px e recuos de segurança simulados. A doca de narração reserva espaço conforme sua altura real e entra no fluxo da página em telas com até 300 px de altura. O [guia da PWA](docs/PWA.md) reúne as verificações para aparelhos Android e iPhone reais.

Deslize para a direita na página para avançar e para a esquerda para voltar. Comece longe das bordas e dos controles. O gesto funciona também no modo imersivo e para nos limites do capítulo. Seleção de texto, toque prolongado, rolagem vertical e zoom têm prioridade. Em Android e iPhone reais, falta conferir os gestos do sistema nas bordas, a seleção com alças e o zoom por pinça.

O Capítulo 2, **O novo Prólogo**, está na revisão 84, com 26 páginas, 116 blocos, 78 MP3 e 8 ilustrações em WebP. Cada página tem uma ilustração. A imagem do quarto abre a primeira página, a do relógio aparece antes do texto da segunda, e a imagem do jornal acompanha o desfecho. As ilustrações compartilhadas são baixadas uma vez por capítulo. O validador confere referências e hashes das faixas.

Quando uma nova versão estiver pronta, toque em **Atualizar app** no perfil ou no leitor. Se estiver com uma versão antiga, feche todas as abas do app e a janela instalada antes de reabrir com conexão. Os downloads e as preferências ficam no dispositivo. [Guia da PWA](docs/PWA.md)

Para ouvir páginas em sequência, abra **Aa → Continuar narração na próxima página** e inicie a narração. A opção vem desligada. Quando ativada, o fim da narração de uma página inicia a seguinte no mesmo capítulo. A leitura de uma palavra, seleção ou trecho avulso fica na página atual. Se o navegador bloquear a reprodução do próximo MP3, o leitor mantém essa faixa pronta e pede um toque em **Ouvir narração**. Falta conferir o avanço com a voz do dispositivo e com MP3 em Android e iPhone reais, inclusive no app instalado.

O leitor salva a posição fracionária do MP3 por página, nível e revisão da faixa. Ela é atualizada durante a reprodução, ao pausar ou buscar na faixa e ao sair da leitura. Ao reabrir, a faixa fica pausada no ponto salvo e retoma com **Ouvir narração**. Use **Reiniciar narração** para começar do início. Um MP3 concluído volta ao início ao ser reaberto, e uma nova revisão inicia uma posição própria. A voz do dispositivo segue o progresso da página, pois a síntese não expõe um cursor de áudio equivalente. Em aparelhos reais, falta verificar a retomada após suspender ou fechar o app, com MP3 online e baixado.

Na tela de leitura, toque em **Modo imersivo** para recolher as barras e os controles principais. **Mostrar controles** fica acessível durante a rolagem. No teclado, **Esc** fecha primeiro a ajuda ou a imagem ampliada, quando aberta, e volta aos controles ao ser pressionado novamente. O modo conserva o ponto visível do texto e a narração em andamento; ao sair para o sumário ou para a biblioteca, os controles retornam. A verificação automatizada no Chrome cobriu foco, rolagem, narração e ajuda a 360 px. Falta conferir o toque e a rolagem em Android e iPhone reais.

O manuscrito e as ilustrações incorporadas estão no Word em `docs/` (ignorado pelo Git). O preparo editorial da obra usará um capítulo por vez.

## Contrato verificado

Na pasta do projeto, use `npm ci` para instalar as dependências de desenvolvimento. Execute `npm run validate:content` para conferir o catálogo e obter a cobertura por nível. Execute `npm test` para testar o exemplo do manual e casos de erro de conteúdo e mídia. Use `npm run audio:text -- content/books/demo/chapters/ch-001.json p001 simple` para obter o roteiro e seu hash.

Os schemas JSON v1 são validados localmente com Ajv. As verificações entre arquivos usam Node.js. Os blocos têm IDs únicos por capítulo, as frases têm IDs locais ao nível do bloco e as ênfases têm intervalos UTF-16. Uma faixa corresponde a uma página e um nível. Marcas de bloco medidas são opcionais. Nenhuma chave de provedor é necessária. A conferência estrutural passou nos três níveis da amostra. Os testes cobrem também uma segunda instalação por dados, caminhos, campos obrigatórios, âncoras repetidas, ênfases, ausência de mídia, hash e marcas sobrepostas.
