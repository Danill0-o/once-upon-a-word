# Once Upon a Word — Especificação de produto e implementação

**Destinatário:** Codex / agente de desenvolvimento  
**Versão:** 1.0 — MVP  
**Nome provisório:** Once Upon a Word  
**Idioma da interface:** português do Brasil; leitura e áudio em inglês, com apoio em português.  
**Natureza:** projeto pessoal, dedicado à autora da fanfic, independente de qualquer outro SaaS.

## 1. Missão e limites do produto

Construir uma pequena biblioteca literária web, mobile-first, instalável como PWA, cujo conteúdo seja preparado manualmente pelo proprietário do projeto. A primeira obra será a fanfic da pessoa que utilizará o leitor. A experiência deve transmitir cuidado pessoal e respeito à obra: ela deve sentir que está lendo uma edição especial do próprio livro, não cumprindo uma aula.

O leitor apresenta cada cena em três versões de inglês, permite consultar traduções contextualizadas em português e reproduz narração do texto, de frases e de palavras. O objetivo é diminuir a fricção, sem pressupor que a leitora já saiba inglês suficiente para leitura independente.

**Não implementar:** lições, quizzes, flashcards, revisão espaçada, metas, pontuações, streaks, rankings, notificações motivacionais, cobranças, analytics comportamental, IA integrada ao frontend, geração automática de traduções/adaptações, scraping de fanfics, sistema de assinatura, contas, multiplayer ou integração com o SaaS principal. Não alterar a obra original para corrigir estilo ou enredo sem autorização.

**Princípio de produto:** acesso imediato à história, controles discretos, ajuda em um toque, nenhuma punição por ler com tradução ou escolher o nível mais fácil. Os dados não são uma avaliação da leitora.

## 2. Decisões de arquitetura

- HTML semântico, CSS moderno e JavaScript ES modules, sem framework obrigatório. Preferir Vanilla JS e ferramentas de desenvolvimento pequenas. Node para validação e testes; Python opcional para gerar áudio. Sem servidor de aplicação em produção.
- Hospedagem estática via GitHub Pages em um repositório novo. Usar caminhos relativos (`./`, `new URL(..., import.meta.url)` conforme contexto) e testar sob `/nome-do-repositorio/`, não apenas na raiz. Links profundos por hash ou query, sem depender de rewrites de servidor.
- PWA com manifesto, ícones próprios, service worker, HTTPS, modo standalone e escopo relativo. Desenvolvimento com servidor local (`localhost`), não `file://`.
- Conteúdo versionado em JSON + WebP + MP3; a aplicação não deve depender de Azure, Google ou Piper para iniciar ou renderizar páginas. Geradores externos produzem arquivos; o leitor só os consome.
- Preferências e progresso em LocalStorage, com chaves prefixadas e versão de schema. IndexedDB apenas quando necessário para bibliotecas importadas ou cache estruturado. Cache API/service worker para assets e offline.
- Sem chaves de API, credenciais, informações privadas, ou textos não autorizados no frontend/repositório público. Dependências e fontes, se houver, preferencialmente locais e licenciadas. Sem trackers.

### 2.1 Privacidade: decisão explícita antes de publicar a fanfic

GitHub Pages é hospedagem pública por padrão, inclusive se o repositório for privado em planos que permitem Pages privado como fonte. Uma senha no JavaScript, URL obscura, `robots.txt` ou `noindex` não restringe acesso. Não publicar obra, traduções, ilustrações nem áudio dela sem a anuência da autora. O uso é pessoal, mas a hospedagem pode tornar o conteúdo público.

Implementar o catálogo estático como caminho principal se a autora aceitar a publicação. Se não aceitar, publicar apenas o aplicativo e conteúdo demonstrativo autoral/permitido; acrescentar importação local opcional de pacote JSON+assets (ZIP, com biblioteca auditada se necessário) para IndexedDB, sem upload do conteúdo a servidor. Neste cenário, o proprietário envia o pacote à leitora, ela importa no celular e recebe novos capítulos por novos pacotes. Não tratar a importação local como requisito do primeiro MVP público. Alternativa posterior: hospedagem com autenticação no edge/servidor, não simulada no frontend. Não criar repositório nem fazer deploy público da obra até a confirmação do proprietário.

Epígrafes de músicas, letras de terceiros, notas de autora e material editorial devem ser separados da narrativa. O capítulo 2 começa com uma epígrafe musical atribuída a Taylor Swift: não incluir automaticamente letras nem gravações na distribuição, nem sintetizar/cantar essa epígrafe; registrar apenas referência/título e, se desejado, link autorizado. As notas de autora ficam em seção opcional, não obrigatória para leitura/narração. A fanfic contém personagens e universo preexistentes: não apresentar o app como publicação oficial nem copiar capas/ilustrações oficiais.

## 3. Experiência e identidade visual

Visual de edição especial de fantasia romântica, adulta, minimalista. Inspiração: papel marfim, gravuras em grafite e tinta, hachuras, ornamentos pequenos, dourado fosco, castelos, rosas, arcos e bibliotecas antigas. Não imitar telas educacionais infantis. Não usar efeitos que prejudiquem contraste, desempenho ou foco.

- Paleta indicativa: papel `#F7F1E5`, tinta `#332B25`, dourado `#A78656`, fundo escuro `#211C19`, texto noturno `#EADCC8`. Validar WCAG AA para texto e estados interativos; dourado não deve ser usado como texto pequeno de baixo contraste.
- Tipografia: serifada literária para títulos/texto (ex.: Lora ou EB Garamond com licença e fallback Georgia); sans-serif legível nos controles. Fonte do corpo inicial 20 px no celular, regulável entre 16 e 28 px; line-height 1.65–1.85; largura máxima de leitura ~65 caracteres. Não bloquear zoom nativo.
- Modo claro, sépia e escuro. Preferências persistentes. Suporte a `prefers-reduced-motion`. Controles com alvo de toque de pelo menos 44 px. Áreas seguras iOS (`env(safe-area-inset-*)`).
- Tela inicial: nome, pequena dedicatória configurável, citação de abertura da própria fanfic (se autorizada), capa, continuar leitura, catálogo. Sem painel de desempenho. Nome da obra e títulos reais fornecidos pelo proprietário; não inventar títulos canônicos. Títulos internos de cenas servem apenas à organização.
- Tela da obra: capa, descrição opcional, capítulos disponíveis, indicação discreta da última posição, botão continuar. Sem níveis ou capítulos bloqueados.
- Tela de leitura: cabeçalho enxuto (voltar, capítulo, índice de páginas, configurações); ilustração no início ou entre blocos; texto; ajuda sob demanda; player inferior recolhível; botões anterior/próxima e acesso ao sumário. Reservar espaço para player fixo não cobrir texto. Em telas pequenas, controles se recolhem; não criar barra de ferramentas enorme.
- Dedicatória sugerida (editável): “Para você, que criou tantos mundos. Que o inglês seja apenas mais uma porta para visitá-los. Com amor.” Não incluir nome, foto ou dados pessoais por padrão.
- Ilustrações originais consistentes com a versão aprovada pela autora (referências fornecidas pelo proprietário). Não assumir automaticamente aparência/cor de cabelo, roupa ou idade ausentes do texto. Manter guia visual por personagem. Exibir alt descritivo e permitir ampliar; a ausência da imagem nunca impede leitura. Evitar spoilers em capas/miniaturas/sumário.

## 4. Paginação narrativa, não paginação por altura

Cada capítulo contém páginas **editoriais**, compostas por blocos narrativos estáveis. Uma página é uma cena curta ou fragmento coeso, que pode rolar verticalmente se necessário. Não cortar dinamicamente ao medir pixels, nem impor layout de duas colunas no celular. A mesma página/bloco deve existir nos três níveis.

Alvo inicial: 80–160 palavras na versão simples por página (flexível), 3–8 blocos pequenos; versão literal pode ter 150–300 palavras. Diálogos e pausas dramáticas podem justificar páginas menores. Não forçar quebra de diálogo ou alterar ordem dos eventos só para respeitar contagem. Se o nível literal ficar longo, subdividir a cena nos três níveis antes da publicação.

Cada página tem ID permanente, ordem explícita, imagem opcional, alt e lista de blocos. Cada bloco tem ID permanente, original PT e versões EN com tradução PT correspondente. Os blocos representam unidades semânticas, não necessariamente parágrafos 1:1. É permitido dividir frases e reunir parágrafos contíguos na preparação editorial, preservando o sentido. Frases dentro da versão têm IDs próprios para tradução contextual. Mudança de nível permanece na mesma página e bloco; nunca assumir que as frases têm correspondência 1:1 entre níveis.

Navegação: anterior/próxima, sumário de capítulos, indicador Página X de Y (por capítulo), teclado em desktop opcional. Não implementar swipe agressivo que interfira com seleção nativa de palavras. Capítulos anteriores devem permanecer acessíveis. Na última página, oferecer próximo capítulo disponível ou retorno à biblioteca, sem erro se ainda não publicado.

## 5. Três versões de leitura e regras editoriais

| Chave estável | Rótulo na interface | Intenção |
|---|---|---|
| `simple` | Inglês simples | A1/A2 aproximado: leitura acessível, estruturas básicas, frases curtas |
| `intermediate` | Intermediário | A2/B1 ou B1/B2 aproximado, conforme a cena, maior riqueza sem excesso |
| `literal` | Tradução integral | Tradução literária fiel do português, natural em inglês, sem simplificação deliberada |

Os níveis são aproximações editoriais, não certificação CEFR. “Literal” é a chave técnica solicitada, mas a interface diz “Tradução integral”: não produzir tradução palavra por palavra artificial. Preservar a voz da autora, ritmo, ambiguidades, humor, ponto de vista e fatos. A leitora pode alternar sem limite. Default simples; manter o último nível usado.

### 5.1 Regras da geração offline/manual

1. Receber capítulo PT integral, preservar cópia original (incluindo ênfases, parágrafos, separadores de cena; não incorporar notas/epígrafes automaticamente). Normalizar apenas whitespace e entidades HTML comprovadamente de transporte. Não confundir marcas de itálico com texto narrativo.
2. Criar mapa de páginas/blocos antes de adaptar. Manter 100% da ordem, diálogos importantes e fatos da cena. Não acrescentar diálogos, eventos, interpretações ou conclusões. Se houver ambiguidade, registrar questão editorial separadamente. A versão simples pode condensar redundância, não apagar motivação, dúvida, culpa ou informação narrativa relevante.
3. Gerar tradução integral natural e versões simples/intermediária diretamente em relação ao original. Simple: palavras frequentes, frases de ~5–15 palavras quando natural, passado simples, discurso direto, conectivos básicos, pouco uso de expressões idiomáticas sem ajuda. Não limitar rigidamente a contagem nem infantilizar. Intermediário: permitir estruturas subordinadas, vocabulário expressivo e tempos comuns. Preservar nomes próprios e termos do mundo fantástico em todos os níveis; fornecer glossário. O vocabulário pode repetir naturalmente, sem inserir exercícios.
4. Para cada frase/bloco em inglês, gerar tradução PT correspondente **à versão inglesa**, não copiar cegamente o original. O PT original permanece disponível separadamente para comparação e autoria. A tradução do inglês simples também deve ser simples/fiel a ele.
5. Criar glossário contextual por ocorrência quando necessário: forma no texto, lema opcional, tradução correta naquele contexto, frase de exemplo opcional. Incluir phrasal verbs e expressões de várias palavras (ex.: `looked away`, `went back in time`, `burst into tears`), substantivos literários e termos de uso cotidiano. Não inventar traduções para seleção arbitrária.
6. Manter um `terminology.json` por livro com nomes PT/EN, pronúncias opcionais e decisões de consistência. Verificar edição oficial em inglês quando disponível/autorizada; não presumir nomes canônicos. Evangeline, Jacks, Caos, Liana, Luc, Marisol, Valenda e Arco da Valorosa são exemplos do material recebido. Traduções provisórias de termos próprios devem ser marcadas para revisão. Não mudar Caos para Chaos sem decisão editorial, nem corrigir grafias de lojas silenciosamente.
7. Revisar correspondência semântica e fluência; gerar JSON validado. Anotar dúvidas fora do texto exibido. Publicar somente conteúdo revisado pelo proprietário/autora. Para capítulos longos, trabalhar por páginas/lotes e conferir cobertura no final.

## 6. Tradução e seleção de texto

Implementar três camadas de ajuda, todas opcionais. O leitor nunca obriga a ativar a tradução.

**A — Tradução de bloco:** opção global “Mostrar português” (desligada ou ligada conforme preferência, botão individual sempre acessível). Exibir a tradução correspondente logo abaixo do texto, com tipografia secundária. A opção “Ver original em português” é separada e pode abrir uma folha inferior ou revelar o bloco original. Evitar colunas estreitas em mobile.

**B — Palavra/expressão:** toque curto em palavra do texto pode abrir painel inferior discreto (desktop: popover) com expressão selecionada, significado contextual, botão ouvir e, se disponível, exemplo e tradução. Prioridade: ocorrência exata de expressão multivocabular > ocorrência da palavra > glossário contextual do bloco > glossário geral do livro, explicitamente rotulado se não contextual. Em caso de dúvida, mostrar as opções de palavra e expressão; não forçar a expansão em todos os casos. Para palavra sem glossário, áudio funciona e apresentar “Tradução específica ainda não preparada” + tradução da frase, quando existente. Não inventar significados. Deixar seleção/copiar nativos funcionarem.

**C — Trecho arbitrário selecionado:** permitir selecionar texto com long press/arrasto, usando Selection/Range em desktop/mobile quando disponível. Para seleção coincidente com expressão anotada, mostrar sua tradução exata. Para frase(s) completa(s) com tradução preparada, combinar traduções dessas frases. Se seleção parcial não anotada, mostrar tradução contextual da frase que contém o trecho, rotulada como **Tradução da frase completa**, e não como tradução exata do trecho. Se atravessar várias frases, mostrar somente as frases relevantes na ordem, com rótulo apropriado. Áudio pode ler o trecho selecionado literalmente. Em MVP offline, não existe tradução arbitrária exata para qualquer seleção não prevista sem modelo/dicionário/API; essa distinção é requisito, não bug. A UI não deve fingir que traduz dinamicamente.

### 6.1 Implementação técnica de seleção

- Renderizar frases com spans semânticos, preservando espaços/pontuação e texto selecionável. Usar `data-block-id`, `data-sentence-id` e `data-level`; se tokenizar palavras, usar `Intl.Segmenter('en', {granularity:'word'})` com fallback Unicode e conservar apóstrofos/hífens. Não transformar cada palavra em botão tabulável (ruim para leitores de tela).
- Glossários por frase usam âncoras `start`, `end` (índices UTF-16, zero-based, end exclusive) e `surface`. O editor/compilador pode fornecer `surface` + `occurrence` (1-based) e resolver offsets de forma determinística; validar `sentence.text.slice(start,end) === surface`. Repetições são anotadas individualmente; não usar busca global cega.
- Mapear Selection/Range para offsets locais com DOM Range e TreeWalker ou mecanismo equivalente; nunca inferir ocorrência somente pelo texto selecionado se ele se repete. `selectionchange`, `pointerup` e eventos touch com debounce; guardar snapshot da seleção antes de abrir painel, pois perder foco pode limpá-la. Não impedir o menu nativo de seleção do iOS/Android. Incluir fallback explícito “Ouvir frase / Traduzir frase” para navegadores onde seleção personalizada seja instável.
- Painel fecha com X, toque fora ou Escape, sem mover a página. Botões de áudio e tradução acessíveis por teclado e leitor de tela. Conteúdo inserido via `textContent`/DOM seguro, nunca HTML arbitrário de arquivos importados. Para itálicos, suportar spans/runs de ênfase validados (opcional) sem quebrar o texto base/offsets.

## 7. Áudio: arquitetura híbrida sem segredo no cliente

### 7.1 MVP — Web Speech API

O módulo `speech.mjs` encapsula `window.speechSynthesis`, `SpeechSynthesisUtterance` e os eventos de reprodução. Permite ouvir palavra, seleção, frase e página, mesmo sem MP3. Divide a narração por frases e cancela a reprodução anterior ao iniciar outro trecho. Expõe reprodução, pausa, parada e velocidade. Em cada reprodução com a voz do dispositivo, consulta as vozes disponíveis e escolhe automaticamente uma voz inglesa, com prioridade para `en-AU`, `en-GB` e `en-US`. Quando offline, prioriza vozes locais disponíveis. A narração pré-gravada usa a voz do próprio MP3.

A reprodução deve começar por gesto explícito do usuário. Safari/iOS e Android podem restringir autoplay, áudio em segundo plano, pausa/retomada, eventos `boundary` e TTS offline. Usar eventos end/error, evitar promessas de sincronização palavra por palavra. Se indisponível, mostrar mensagem simples e manter tradução/leitura funcionais. Testar no aparelho real antes de prometer comportamento.

A tela dedicada de audiolivro reutiliza o mesmo player, o nível atual e as faixas do capítulo. A reprodução iniciada pela leitora continua automaticamente dentro do capítulo. O temporizador de 15, 30, 45 ou 60 minutos pausa a narração e salva a posição do MP3. A retomada começa pausada e o prazo vale durante a sessão na tela de audiolivro. A leitura mantém sua própria preferência de avanço automático.

### 7.2 Narração de qualidade — arquivos gerados previamente

Usar MP3 por **página e versão** (opcionalmente por bloco). Página possui referência de áudio por nível. O arquivo contém exclusivamente o inglês daquela página/versão, respeitando ordem e pausas. Não narrar tradução ou notas por engano. Use uma voz consistente por obra/versão e o mesmo sotaque preferencial. Escolher voz após testar amostras com a leitora; não presumir que a voz australiana é obrigatória. Nomes próprios podem exigir léxico/pronúncia SSML aprovado, sem mudar o texto mostrado. Evitar narração de letras de músicas.

Player HTMLAudioElement: play, pause, seek, duração/posição, taxa, replay, avançar/retroceder ~10s, próxima página. Carregar apenas metadados inicialmente; não pré-baixar toda a obra. Se áudio faltar/404/estiver desatualizado, usar Web Speech e indicar discretamente “Voz do dispositivo”. Se nenhuma síntese estiver disponível, continuar leitura sem áudio. Parar áudio em mudança de capítulo/página/nível; não misturar arquivos de versões diferentes. Se ouvir palavra durante narração, pausar; depois retornar ao ponto anterior por comando explícito, não tocar dois áudios simultaneamente.

MVP: sincronização por página. Extensão: `cues` por bloco com tempos em ms medidos e validados (ou produzidos ao juntar trechos de áudio). Destacar bloco e rolar somente se a leitora ativar acompanhamento. Não simular timings estimados como sincronização precisa; não adicionar alinhamento palavra a palavra na primeira versão. Modo “Ouvir” pode ampliar player e permitir ouvir páginas consecutivas, quando o navegador permitir continuidade, com desligamento por padrão para evitar surpresa.

### 7.3 Provedores externos/local (somente scripts de produção)

- Azure Speech: cota F0 publicada de 500 mil caracteres/mês para voz neural, sujeita a limites específicos. Usar síntese em tempo real por blocos/páginas (não pressupor que Batch Synthesis esteja disponível em F0). SDK/REST oficial. Salvar MP3. Chave/região via variáveis de ambiente `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`. Não migrar para S0 automaticamente. Referências ao final.
- Google Cloud TTS: tabela oficial consultada indica 1 milhão de caracteres de uso gratuito para Neural2/mês (também indica Chirp 3 HD conforme SKU); requer conta/billing e excedentes podem ser cobrados. Usar Application Default Credentials e API oficial; verificar SKU, região, política de uso/armazenamento e preços antes de ativar. Dividir requisições nos limites atuais do provedor; não assumir limites idênticos ao Azure. Alertas de orçamento não são travas rígidas de gasto.
- Piper TTS: síntese local neural, sem cota de API; instalar versão mantida, baixar modelo de voz licenciado para o uso e verificar licença de cada modelo/áudio resultante. Gerar WAV e converter a MP3 via FFmpeg se necessário. Opção de menor dependência de serviços externos, qualidade varia por voz. Não usar endpoints não oficiais ou scraping de serviços TTS.

Criar interface CLI extensível, por exemplo `python scripts/generate_audio.py --book fanfic --chapter ch-001 --level simple --provider azure --voice <voice> --dry-run`. Script recebe texto do JSON, conta caracteres (estimativa conservadora inclui SSML quando usado), exibe custo estimado/cota configurada, só executa síntese com `--execute`, controla limite local configurável e falha ao excedê-lo; não disparar em CI/deploy nem no navegador. `--dry-run` sem rede. Fazer retry limitado/backoff em 429/5xx, registrar falhas sem chaves, evitar duplicação usando hash do texto+voz+configuração e escrita atômica; não sobrescrever áudio existente por padrão. Gerar/atualizar referências de áudio e hash em arquivo de metadados; se texto mudar, marcar áudio obsoleto e exigir regeneração. Não publicar arquivos vazios. A leitura funciona sem configurar qualquer provedor. Implementar primeiro Web Speech; depois Piper ou Azure; Google fica adaptador opcional. Não exigir cadastro nos três.

Exemplo de volume: 2.000 palavras por versão, 3 versões, ~6 caracteres/palavra com espaços = ~36 mil caracteres/capítulo. Aproximadamente 13 capítulos/mês em 500 mil caracteres e 27 em 1 milhão, antes de overhead/repetições; a quantidade real depende do texto e do faturamento. MP3 64–96 kbps mono é ponto de partida; 10 minutos a 64 kbps ~4,8 MB. Baixar áudio offline seletivamente e monitorar tamanho de Git. Não armazenar WAV bruto no repositório publicado.

## 8. Contrato de dados v1

Repositório separado, formato legível e validável. Não depender de importação de PDF/ePub. Exemplo de estrutura:

```text
once-upon-a-word/
  index.html
  manifest.webmanifest
  sw.js
  .nojekyll
  .gitignore
  .env.example
  package.json
  README.md
  AGENTS.md
  assets/
    icons/
    fonts/
  css/
    base.css
    reader.css
  js/
    app.js
    library.js
    reader.js
    selection.js
    speech.js
    audio-player.js
    storage.js
    offline.js
  content/
    library.json
    books/
      fanfic/
        book.json
        terminology.json
        cover.webp
        chapters/
          ch-001.json
          ch-002.json
        illustrations/
          ch-001-p001.webp
        audio/
          ch-001-p001-simple.mp3
  schemas/
    library.schema.json
    book.schema.json
    chapter.schema.json
  scripts/
    validate-content.mjs
    generate_audio.py
  tests/
    content.test.mjs
    reader.spec.mjs
  docs/
    PRODUCT_SPEC.md
    CONTENT_AUTHORING.md
    AUDIO_GENERATION.md
    DEPLOYMENT.md
```

**Catálogo `content/library.json`**: `{ "schemaVersion": 1, "books": [{ "id": "fanfic", "path": "books/fanfic/book.json" }] }`. Resolver caminhos relativos ao arquivo JSON que os declara. Livro `book.json`: `schemaVersion`, `id`, `title` (real ou provisório explicitamente configurado), `author` opcional com anuência, `description` opcional, `cover` opcional, `chapters` lista ordenada `{id, title, path}`, `terminology` opcional, `contentRevision`. Capítulo: `schemaVersion`, `bookId`, `id`, `title`, `number`, `contentRevision`, `pages` lista ordenada. Notas autorais opcionais em campo separado, não renderizadas no player. Sem catálogo hardcoded no JavaScript.

### 8.1 Exemplo de capítulo (fixture parcial, a partir da abertura fornecida)

Este exemplo serve para testar o contrato; não representa tradução completa do capítulo nem definição canônica de títulos. Substituir por conteúdo editorial aprovado. A âncora do glossário é declarativa e compilável, de forma a evitar contar caracteres manualmente.

```json
{
  "schemaVersion": 1,
  "bookId": "fanfic",
  "id": "ch-001",
  "title": "Capítulo 1",
  "number": 1,
  "contentRevision": 1,
  "pages": [
    {
      "id": "p001",
      "illustrations": [],
      "audio": {},
      "blocks": [
        {
          "id": "b001",
          "originalPt": "“Toda história tem potencial para infinitos fins, querida”. Sua mãe repetia aquela frase toda vez que terminava um conto.",
          "versions": {
            "simple": {
              "sentences": [
                {"id": "s01", "text": "Every story can end in many ways, my dear.", "pt": "Toda história pode terminar de muitas maneiras, querida."},
                {"id": "s02", "text": "Her mother said this every time she finished a story.", "pt": "Sua mãe dizia isso toda vez que terminava uma história."}
              ],
              "glossary": [
                {"sentenceId": "s01", "surface": "in many ways", "occurrence": 1, "pt": "de muitas maneiras"},
                {"sentenceId": "s02", "surface": "every time", "occurrence": 1, "pt": "toda vez que"}
              ]
            },
            "intermediate": {
              "sentences": [
                {"id": "s01", "text": "Every story can have countless endings, darling.", "pt": "Toda história pode ter incontáveis finais, querida."},
                {"id": "s02", "text": "Her mother repeated those words whenever she finished telling a tale.", "pt": "Sua mãe repetia aquelas palavras sempre que terminava de contar um conto."}
              ],
              "glossary": [
                {"sentenceId": "s01", "surface": "countless endings", "occurrence": 1, "pt": "incontáveis finais"}
              ]
            },
            "literal": {
              "sentences": [
                {"id": "s01", "text": "Every story holds the potential for infinite endings, darling.", "pt": "Toda história contém o potencial para infinitos finais, querida."},
                {"id": "s02", "text": "Her mother repeated that phrase every time she finished a tale.", "pt": "Sua mãe repetia aquela frase toda vez que terminava um conto."}
              ],
              "glossary": [
                {"sentenceId": "s01", "surface": "holds the potential for", "occurrence": 1, "pt": "contém o potencial para"}
              ]
            }
          }
        }
      ]
    }
  ]
}
```

Aspas dos diálogos e itálicos devem ser preservados na edição final; o fixture demonstra a estrutura. Para juntar frases, usar espaço único salvo que haja indicação validada de quebra (campo opcional `breakBefore`, por exemplo). ID de frase é único dentro da versão/bloco, não global. O aplicativo deriva texto completo das frases e tradução delas, sem duplicar campos que possam divergir. IDs de página/bloco/nível formam a chave estável do progresso. Para a primeira implementação, original PT usa texto simples; definir extensão segura de ênfase antes de publicar trechos em que itálico seja relevante.

**Ilustração:** `{ "id":"i001", "src":"../illustrations/ch-001-p001.webp", "alt":"...", "placement":"before" }`. Opcional `afterBlockId` para posição interna (validar ID). **Áudio:** `audio.simple = { "src":"../audio/ch-001-p001-simple.mp3", "voice":"...", "provider":"...", "textHash":"sha256:...", "cues":[{"blockId":"b001","startMs":0,"endMs":4200}] }`. Cues opcionais; exemplo de tempo meramente ilustrativo. O hash deve ser do texto EN canonizado exatamente como enviado à síntese (mais metadados da configuração em hash separado, se necessário). URLs de conteúdo só relativas e dentro do escopo permitido; validar contra path traversal e protocolos inseguros. Para importação privada, resolver caminhos dentro do pacote virtual.

### 8.2 Validação obrigatória

`npm run validate:content` deve falhar em: schema desconhecido, IDs duplicados, catálogo quebrado, página sem blocos, qualquer nível ausente, frase/tradução vazia, ocorrência inválida, âncora ambígua, offsets inconsistentes, referência a imagem/áudio inexistente, caminhos fora do livro, cues inválidos, áudio declarado com hash obsoleto. Áudio e imagens não declarados são opcionais; não inventar caminhos de mídia. Verificar `bookId`/ordem/números de capítulos. Alertar (não necessariamente falhar) para páginas longas, imagens grandes e glossário vazio. Gerar relatório de contagens/cobertura por nível. A verificação estrutural não substitui revisão semântica humana.

## 9. Direção editorial dos capítulos fornecidos

O texto de referência tem romance fantástico, viagem no tempo e introspecção. Não se trata de uma história infantil. O capítulo 1 tem o dilema moral de Evangeline diante das pedras e de Caos, seu desejo de salvar a relação com Jacks, o uso precipitado das pedras e a chegada a Valenda. O capítulo 2 inicia com desorientação, culpa e luto; introduz Marisol e a morte de Agnes, passa pela rotina na loja, a conversa com Luc e termina na revelação da foto de Jacks como herdeiro. Preservar essas transições e surpresas. O capítulo 2 tem cerca de 3,4 mil palavras incluindo epígrafe/notas; preparar em lotes, sem tentar comprimir tudo em uma página. Não inferir o nome oficial da fanfic ou dos capítulos a partir do conteúdo.

### 9.1 Mapa preliminar para capítulo 1

Os números são sugestões de cortes, não paginação final. Refinar após alinhamento das três versões. As descrições servem a ilustrações, não a novos acontecimentos.

| Página | Unidade narrativa | Ideia de ilustração |
|---|---|---|
| 1 | A lembrança dos contos de Liana e dos finais possíveis | Livro aberto e mãos sobre páginas, memória acolhedora |
| 2 | Evangeline volta a si diante do arco abandonado | Arco monumental em ruínas, pote e pedra |
| 3 | Caos abre o baú, a magia cresce, nasce a alternativa | Baú de ferro com três pedras, quarta na mão |
| 4 | O tempo, o silêncio e a possibilidade de retornar | Evangeline contemplando a pedra, ambiente suspenso |
| 5 | O que poderia recuperar: loja, pais, Luc, Apollo, Jacks | Composição de lembranças, sem representar eventos como reais |
| 6 | A lógica de Jacks, a maldição e sua decisão de fugir | Figura de Jacks distante, evocação subjetiva |
| 7 | A dor de Evangeline, desejo de conversar e lutar pelos dois | Close das mãos e rosto, sem inventar diálogo |
| 8 | O sussurro da frase, os anjos e a censura de Caos | Dois anjos diante do arco |
| 9 | A hesitação, as quatro pedras e a promessa a Caos | Mãos com as pedras, tensão silenciosa |
| 10 | Caos tenta impedir, ela deseja voltar e fecha os olhos | Magia e movimento, sem revelar a cena seguinte antes do texto |
| 11 | O despertar em seu quarto em Valenda | Quarto familiar, página curta ou fecho do capítulo |

### 9.2 Mapa preliminar para capítulo 2

Expandir cada unidade em uma ou mais páginas. Alvo indicativo de 18–25 páginas, sujeito à adaptação. Cenas sugeridas: despertar e reconhecimento do quarto; colcha e colapso; culpa e passagem do relógio; esperança de reencontrar os pais; quarto vazio; descida à cozinha; Marisol em preto com chá; diálogo sobre o luto; notícia de Agnes e situação das duas; salto de um mês; divisão das lojas e biblioteca; rotina e Luc como amigo; caderno de pistas e Caraval; saudade de Jacks; decisão de criar novas memórias; dúvidas sobre o amor de Jacks; chegada de Luc; fechamento da loja; ida à padaria; conversa ouvida sobre o herdeiro; Mabel e recorte do jornal; revelação de Jacks.

Ilustrações especialmente adequadas: quarto com flores pintadas e colcha creme, relógio de cabeceira, cozinha iluminada com xícara de chá, biblioteca escondida, loja de curiosidades, caderno aberto, Luc junto à janela sob o sol, sineta da padaria, vitrine de tortas, recorte do jornal. Não colocar o retrato de Jacks no sumário ou antes da revelação final. Não preencher detalhes visuais não fornecidos como se fossem canônicos. Usar placeholders neutros durante desenvolvimento até receber imagens geradas/aprovadas.

## 10. Fluxo manual de manutenção

1. Proprietário salva texto original privado fora do Git público; fornece ao ChatGPT/Codex o capítulo e `docs/CONTENT_AUTHORING.md`, schema e terminologia do livro.
2. Agente propõe mapa de páginas/blocos e gera versões/traduções/glossário alinhados. Revisar continuidade, fidelidade e cobertura. Se o capítulo for longo, produzir vários lotes com IDs previamente definidos.
3. Gerar prompts de imagens de acordo com cada página e guia visual, sem necessidade de uma imagem por página. Receber arquivos do proprietário, converter para WebP com dimensões úteis (ex.: ~1200 px lado maior, qualidade adequada) e alt. Não chamar gerador de imagem automaticamente no site.
4. Opcionalmente gerar áudio de `simple` primeiro e outras versões depois; ausência de MP3 não bloqueia publicação. Validar voz/nomes e áudio amostral. Registrar metadados/hash.
5. Acrescentar JSON/arquivos e entrada em `book.json`. Não mudar código para adicionar capítulo. `npm run validate:content`, `npm test`, revisão visual. Em atualização editorial, aumentar `contentRevision`, preservar IDs e regenerar apenas áudio alterado.
6. Commit e push de conteúdo autorizado; CI valida e publica. A PWA detecta atualização da biblioteca, sem apagar progresso. Caso de pacote privado: gerar pacote local e compartilhar com a leitora em vez de publicar o texto.

O fluxo não exige geração de áudio automática no app. O custo recorrente principal é editorial, não técnico. O conteúdo deve ser utilizável mesmo quando a geração de imagens ou narração atrasar.

## 11. Progresso e preferências

Persistir apenas dados necessários: `bookId/chapterId/pageId/blockId`, nível, posição aproximada/scroll, posição de áudio opcional, tema, tamanho de fonte, modo tradução e velocidade. Atualizar ao navegar e com debounce ao rolar. Restaurar por IDs e fallback para página/bloco existentes se conteúdo mudou; nunca travar se LocalStorage for bloqueado/corrompido. Sem login ou sincronização entre dispositivos na v1; avisar discretamente que limpar dados pode apagar progresso. “Continuar leitura” é conveniência, não avaliação. Opcionalmente exportar/importar progresso em JSON posteriormente, sem confundir com conteúdo da biblioteca. Não coletar palavras consultadas, tempo de estudo ou estatísticas.

## 12. PWA e modo offline

Manifest: `name`, `short_name`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, cores, ícones 192/512 e maskable. Usar service worker na raiz do projeto com escopo restrito a ele. Explicar instalação no Android/Chrome e iOS/Safari (Adicionar à Tela de Início) sem exigir `beforeinstallprompt` onde não existe. Navegação web normal sempre disponível.

- Pré-cache mínimo do shell, CSS, JS, ícones e fonte essencial. Não pré-cachear todos os livros/áudios. Cache versionado por build. `activate` remove apenas caches antigos pertencentes a este app, nunca outros projetos no mesmo domínio GitHub Pages.
- Catálogo/conteúdo: network-first com timeout e fallback em cache; atualizar revisões, sem invalidar leitura em andamento. Imagens: cache lazy. Offline explícito “Baixar capítulo” baixa JSON e assets selecionados (texto/imagens por padrão, áudio opcional por nível); mostrar progresso, tamanho aproximado e remoção de downloads. Verificar todas as referências antes de marcar completo. Se atualização de um capítulo falhar, manter versão anterior íntegra.
- MP3 offline: testar requisições HTTP Range usadas pelo player; não servir resposta 200 cacheada como se fosse 206. Implementar tratamento correto de Range ou carregar Blob/URL local para áudio baixado. Revogar object URLs. Se não suportado no MVP, marcar áudio offline indisponível sem prejudicar texto.
- Browser pode remover storage por pressão de espaço; tratar `QuotaExceededError` e cache faltante. Não prometer offline permanente. Se página nunca baixada e sem conexão, oferecer retorno a capítulo disponível. Atualizações de shell devem ser aplicadas quando seguro (ex.: próxima abertura ou confirmação), sem resetar áudio/progresso.

## 13. Deploy e segurança operacional

Novo repositório sugerido `once-upon-a-word`. Proprietário cria/autoriza o repositório e decide privacidade. GitHub Pages via Settings > Pages, source branch `main` root (projeto simples) ou Actions workflow. Preferir Actions com validação/testes e deploy apenas de arquivos estáticos permitidos, sem scripts, segredos e originais privados. Usar caminho relativo do repositório, HTTPS e `.nojekyll` quando necessário. Permissões mínimas do workflow. Nunca publicar `.env`, chaves, credenciais JSON, arquivos temporários, logs de geração ou modelos Piper grandes; `.gitignore` não remove segredos já commitados. Se houver segredo acidental, revogar/rotacionar. Não implementar senhas estáticas falsas. Não acoplar o app ao repositório/infra do SaaS existente.

Teste local: documentar `npm install` (se dependências de dev), `npm run dev` (servidor estático), `npm run validate:content`, `npm test`. Build opcional; se usar Vite por conveniência, `base` relativo e deploy de `dist` apenas. Preferir um caminho simples e documentá-lo, não criar duas arquiteturas. CORS: conteúdo no mesmo origin; não buscar arquivos de terceiros em runtime. Não usar links absolutos `/content/...`.

## 14. Etapas de implementação para o Codex

### Fase A — primeiro incremento funcional

1. Inicializar estrutura independente, README/AGENTS, schema e fixture de 2–3 páginas (texto original demonstrativo ou trechos autorizados fornecidos). Não começar adaptando dezenas de capítulos nem criando imagens sem pedido.
2. Biblioteca + capítulo + navegação por página/bloco, níveis simples/intermediário/integral, tradução por bloco e original PT, temas/tamanho, progresso local. Visual mobile-first bem acabado.
3. Glossário por ocorrência, seleção de frase/palavra, painel e fallback honesto. Web Speech para palavra/frase/página, controles básicos e mensagens de erro. Tests unitários do schema, resolução de paths/âncoras e progresso.
4. Player MP3 opcional já compatível com schema, sem exigir arquivos reais ou credenciais. Usar fixture de teste permitido ou mock para testes automatizados, não fingir áudio gerado.

### Fase B — utilização no celular

Manifest, ícones, instalação, service worker, leitura offline de capítulos, catálogo atualizado e teste real de instalação. Deploy GitHub Pages somente após confirmar autorização/publicação. Primeiro capítulo pode ser produzido em paralelo pelo proprietário, com o contrato já estabilizado.

### Fase C — narração pré-gerada e refinamento

CLI dry-run + um provedor real (preferir Piper ou Azure), pipeline de áudio com hash/validadores, player com rate/seek, downloads de áudio e teste Range/Blob. Outros adaptadores apenas se necessários. Cues por bloco opcionais depois. Ajustar conforme a leitora usar o app. Não introduzir gamificação em fases futuras sem pedido explícito.

## 15. Critérios de aceite e testes

- Abertura no celular 360–430 px e desktop sem overflow horizontal; contraste e áreas de toque adequados; zoom/seleção nativa funcionam; player não encobre conteúdo. Testar Android Chrome e iPhone Safari/standalone no aparelho real. Playwright em Chromium/WebKit é útil, mas não substitui aparelhos, especialmente TTS.
- Abrir catálogo, ler página, alternar os 3 níveis e manter bloco correspondente. Tradução do nível atual correta; original PT distinto. Sem mudança de capítulo ao abrir painel; alterar tema e fonte sem perder posição.
- Tocar `every time` ou palavra anotada e receber significado contextual. Testar mesma palavra repetida com sentidos distintos, phrasal verbs, apóstrofo, pontuação, seleção parcial, múltiplas frases e palavra sem entrada. Seleção arbitrária sem anotação exibe tradução de frase rotulada; não inventa tradução. Com teclado, acesso aos controles de ajuda de frase e áudio.
- Pronunciar texto selecionado em inglês com a voz disponível, cancelar a reprodução anterior e tratar a ausência de síntese. Iniciar áudio por gesto da leitora. Reproduzir o MP3 correspondente ao nível quando disponível, com síntese do dispositivo como fallback. Testar pausa, mudança de página, mudança de nível, alternância entre síntese e MP3, falha de rede ou arquivo e cache obsoleto.
- Recarregar e reabrir PWA: progresso/tema/nível preservados. Se página removida, fallback seguro. Catálogo atualizado detecta novo capítulo sem apagar leitura. Sem rede após download: texto/imagens disponíveis; áudio somente se baixado e suportado. Sem rede em conteúdo novo: estado amigável. Storage indisponível: leitura continua.
- Adicionar capítulo JSON + entrada de catálogo sem alterar JS/CSS; validação detecta referências/âncoras quebradas. Sem imagens/áudio: capítulo funciona. Sem secrets no bundle ou histórico de commits criados. Deploy sob subpath funciona (assets, navegação, service worker, manifest).
- Não há login, metas, pontos, revisão espaçada, lições, notificações de estudo ou métricas comportamentais. A aplicação não envia seleção ou obra para APIs de tradução nem sintetiza em nuvem por conta própria. A voz do dispositivo pode utilizar um serviço remoto do sistema.

## 16. Instrução final ao agente

Use esta especificação como fonte de verdade. Implemente a Fase A em incrementos pequenos, valide e documente as decisões. Se o repositório estiver vazio, inicialize-o; se tiver código, inspecione antes de modificar, não sobrescreva trabalho existente. Não tocar em outros repositórios. Não adicionar dependências/frameworks sem necessidade clara. Não bloquear MVP por ausência de credenciais, ilustrações ou capítulo completo. Se houver decisões não cobertas, escolher a opção mais simples, reversível e segura e registrar no README; não inventar conteúdo editorial. Entregar código executável, documentação de como rodar, exemplos de dados, testes e resultados reais. Distinguir funcionalidades concluídas de propostas e limitações, especialmente no celular. Não afirmar que testou aparelho ou provedor sem ter feito. Não fazer publicação pública da obra sem confirmação. Priorizar a experiência de leitura e a possibilidade de crescer por novos arquivos, não por novas funcionalidades.

## 17. Referências técnicas verificadas (dezembro de 2026)

- GitHub Pages / HTTPS e visibilidade: https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
- Service workers: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
- PWA caching: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching
- Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
- Vozes disponíveis e localService: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices e https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService
- Azure Speech preços: https://azure.microsoft.com/pt-br/pricing/details/speech/ ; limites: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits
- Google Cloud TTS preços: https://cloud.google.com/text-to-speech/pricing
- Piper mantido: https://github.com/OHF-Voice/piper1-gpl ; licenças: https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md

Preços/cotas e suporte de navegador podem mudar; validar novamente no momento da implementação do provedor. As regras de design, paginação, níveis e prioridades são decisões propostas para este projeto, não exigências de padrões técnicos.
