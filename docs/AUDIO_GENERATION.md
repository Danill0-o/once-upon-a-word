# Narração com Google Cloud Text-to-Speech

A ferramenta Node.js produz um MP3 por página e nível. A chave editorial do provedor é `google-cloud-tts`. No celular, o leitor reproduz esses arquivos e usa a Web Speech API para pronunciar seleções. A autenticação do Google pertence exclusivamente ao computador que prepara o livro.

## Preparar o Google Cloud

1. Abra o seletor de projetos do Console e escolha **Novo projeto**. Copie o ID atribuído. Nos exemplos ele é `onde-upon-a-word`. Se esse ID já pertencer a outro projeto, use o seu ID em todos os passos. [Console do Google Cloud](https://console.cloud.google.com/projectcreate)
2. Selecione o projeto, abra **Faturamento** e vincule uma conta de faturamento ativa. Consulte a tarifa da categoria de voz antes de testar. Alertas de orçamento ajudam a acompanhar o custo e podem chegar depois do consumo. [Preços oficiais](https://cloud.google.com/text-to-speech/pricing)
3. Em **APIs e serviços → Biblioteca**, procure **Cloud Text-to-Speech API** e clique em **Ativar**. [Preparação e exemplo oficial Node.js](https://docs.cloud.google.com/text-to-speech/docs/create-audio-text-client-libraries)
4. Instale o Google Cloud CLI para o seu sistema e abra um novo terminal. Execute os comandos abaixo. No navegador, entre com o usuário autorizado para o projeto. O segundo login cria as ADC usadas pela biblioteca Node. Se o último comando indicar falta da permissão `serviceusage.services.use`, peça ao administrador acesso de consumidor de serviços no projeto de cota. [Instalação do CLI](https://cloud.google.com/sdk/docs/install) · [Autenticação para síntese](https://docs.cloud.google.com/text-to-speech/docs/authentication)

```sh
gcloud init
gcloud auth application-default login
gcloud auth application-default set-quota-project onde-upon-a-word
```

## Preparar o projeto e testar a voz

Use Node.js 22.13 ou superior. Execute `npm ci` na raiz. Copie `.env.example` para `.env` ou atualize o seu arquivo local. Defina `GOOGLE_CLOUD_PROJECT` com o mesmo ID do projeto de cota. A autenticação usa ADC e dispensa baixar uma chave JSON de conta de serviço.

A voz padrão é `en-GB-Chirp3-HD-Gacrux`, em inglês britânico. Se houver configuração antiga no `.env`, atualize `GOOGLE_TTS_VOICE` e remova `GOOGLE_TTS_LANGUAGE` para derivar o idioma da voz, ou ajuste essa variável para `en-GB`. Ao escolher outra voz com `--voice`, o idioma acompanha o prefixo dessa voz. O formato do contrato é MP3. [Catálogo oficial de vozes](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types)

```sh
npm run audio:generate -- content/books/demo/chapters/ch-001.json --page p001 --dry-run
npm run audio:test
```

O primeiro comando estima as três faixas sem rede. O segundo testa ADC e síntese real ao confirmar **SIM** em um terminal interativo. Ele regrava apenas a versão simples da primeira página demonstrativa e salva `content/books/demo/audio/ch-001-p001-simple.mp3`. Abra esse arquivo em um player de áudio local para escutar. Se houver falha de autenticação, confira a conta ADC, o projeto de cota, a API e o faturamento.

## Gerar conteúdo aprovado

Depois de cadastrar o livro uma vez no catálogo, coloque cada JSON novo em `content/books/fanfic/chapters/`, com o nome que corresponde ao ID, como `ch-001.json`. O gerador inclui o capítulo no `book.json` em ordem numérica e cria a pasta `audio/` do livro ao salvar a primeira faixa. As ilustrações ficam em `illustrations/`. Os arquivos do teste manual de síntese estão em `private/tts-test/`.

Para cadastrar a obra pela primeira vez, crie `content/books/fanfic/book.json` com `{"schemaVersion":1,"id":"fanfic","title":"Título da obra","contentRevision":1,"chapters":[]}`. Use o título da autora e acrescente `{"id":"fanfic","path":"books/fanfic/book.json"}` à lista `books` do catálogo em `content/library.json`, preservando as entradas existentes. Na árvore privada, faça essa preparação nos caminhos equivalentes a partir de `private/content/`.

```sh
npm run audio:generate -- content/books/fanfic/chapters/ch-001.json --dry-run
npm run audio:generate -- content/books/fanfic/chapters/ch-001.json
npm run validate:content
```

Confirme com `SIM` quando o plano estiver correto. Para o próximo capítulo, substitua `ch-001.json` por `ch-002.json` ou pelo ID correspondente. Para uma biblioteca exclusivamente privada, use a mesma estrutura em `private/content/` e valide com `npm run validate:content -- private/content`.

```sh
npm run audio:generate -- content/books/demo/chapters/ch-001.json --page p001
npm run audio:generate -- content/books/demo/chapters/ch-001.json --level simple --voice en-GB-Chirp3-HD-Gacrux
npm run audio:generate -- content/books/fanfic/chapters/ch-001.json
```

Use o último comando somente para texto autorizado para envio ao Google. Os filtros podem ser combinados. O comando compara roteiro, provedor, voz, formato e integridade do MP3. O idioma está vinculado ao nome da voz. Alterações somente no português preservam a faixa. Use `--force` para regravar uma seleção. Antes de enviar, confira o plano e confirme. Páginas acima de 5.000 bytes UTF-8 são identificadas por página e nível. Revise a divisão editorial e repita. [Limites da API](https://docs.cloud.google.com/text-to-speech/quotas)

## Alinhar os blocos ao MP3 final

O padrão de entrega é um MP3 por página e nível, com uma marca `cues` para cada bloco. A síntese grava a faixa e seu `textHash`. A medição das marcas acontece depois, sobre o MP3 que será distribuído.

### Preparação local

Para medir pela primeira vez, instale o motor e baixe o modelo na pasta privada. A simulação e a aplicação de um relatório já medido usam as dependências normais do projeto.

```powershell
npm.cmd install --prefix private/audio-alignment --no-save --no-package-lock onnxruntime-node@1.31.1 audio-decode@4.3.1
curl.exe -fL 'https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/a19f851/onnx/model_quantized.onnx' -o private/audio-alignment/model.onnx
curl.exe -fL 'https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/a19f851/vocab.json' -o private/audio-alignment/vocab.json
```

O comando processa o roteiro e o MP3 localmente com Wav2Vec2. [Modelo ONNX](https://huggingface.co/Xenova/wav2vec2-base-960h/tree/main/onnx)

### Medir, conferir e aplicar

```powershell
npm.cmd run audio:align -- content/books/fanfic/chapters/ch-002.json --dry-run
npm.cmd run audio:align -- content/books/fanfic/chapters/ch-002.json --report private/audio-alignment/ch-002-report.json
npm.cmd run audio:align -- content/books/fanfic/chapters/ch-002.json --apply private/audio-alignment/ch-002-report.json
```

Use `--page p001` e `--level simple` para limitar a medição. Por padrão, o comando reaproveita as marcas completas. Use `--force` para medir novamente. A opção `--report` pede um nome de arquivo novo e informa a cobertura por página e nível. Confira as marcas antes de aplicar, sobretudo as sinalizadas para escuta. A aplicação reconfere o roteiro e o MP3 e incrementa as revisões quando houver mudanças.

O alinhador trabalha com roteiro inglês. Quando encontra algarismos, sinaliza a faixa para revisão, pois a pronúncia pode depender do contexto. Nesses casos, confira os tempos pelo procedimento manual.

### Conferência manual

1. Extraia o roteiro e o hash da página e do nível com `npm run audio:text -- content/books/fanfic/chapters/ch-001.json p001 simple`. Verifique se o hash coincide com o da faixa.
2. Alinhe o roteiro à gravação final. Nos capítulos 1 e 2, o alinhamento foi feito localmente com Wav2Vec2. Cada nível tem sua própria faixa e seus próprios tempos. [Alinhamento com Wav2Vec2](https://docs.pytorch.org/audio/stable/tutorials/forced_alignment_tutorial.html)
3. Grave os limites medidos em `audio[nivel].cues`, com `blockId`, `startMs` e `endMs`. Siga a ordem editorial e confirme que o último intervalo cabe na duração do MP3. Confira pela escuta se o início de cada bloco preserva a primeira palavra e se a transição soa natural.
4. Atualize `contentRevision` do capítulo e da obra. Execute `npm run validate:content` e `npm test`. No leitor, use **Ouvir bloco** no início e no meio de uma faixa de cada nível. Confira a posição na barra e teste pausa, velocidade e busca.

Reutilize as marcas quando o MP3 for reaproveitado. Se uma faixa for regravada, meça novamente os tempos, mesmo quando a voz e o hash coincidirem. Se o alinhamento ainda estiver em preparação, registre as faixas pendentes no relatório editorial.

## Controlar consumo, validar e publicar

Os limites iniciais são `AUDIO_MAX_CHARACTERS=100000` por execução e `AUDIO_MONTHLY_CHARACTERS=800000` no total mensal. Antes de cada chamada, o gerador reserva os caracteres em `private/audio-usage.sqlite`, por mês UTC e categoria de voz. A reserva persiste mesmo após falha. A execução seguinte reutiliza faixas válidas e reserva novamente qualquer requisição necessária. Preserve esse arquivo entre sessões. Ele cobre este ambiente local. Outros computadores, serviços e diferenças de tarifação podem produzir totais diferentes no faturamento do Google. Confira o painel de faturamento e configure alertas no projeto.

Cada faixa concluída atualiza o capítulo e o índice da obra. Após uma interrupção, repita o comando. Se restar `.audio-work/writer.lock`, confira se o PID registrado já terminou antes de remover somente essa trava. Preserve a pasta de trabalho para recuperar a gravação pendente.

Execute `npm run validate:content` e `npm test`. Escute a página em cada nível. Após autorização, publique em uma branch separada apenas HTML, CSS, JS, assets aprovados, catálogo, índices, capítulos e mídias referenciadas com os caminhos relativos originais. Exclua manuscrito, ADC, `.env`, `private/` e `.audio-work/`. Em **Settings → Pages**, selecione a branch de distribuição e sua raiz. [Configuração do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
