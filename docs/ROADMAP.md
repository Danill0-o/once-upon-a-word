# Próximas etapas do Once Upon a Word

Inventário da versão local. Cada item pode ser implementado e verificado em um incremento. O refinamento mantém o foco na leitura e na narração e usa o contrato editorial v1 como ponto de partida.

## Fase 1 · Conforto e portabilidade

| Recurso | Situação atual |
| --- | --- |
| Instalação como PWA | Implementada com manifesto, ícones próprios e service worker no subcaminho do GitHub Pages. |
| Leitura offline por capítulo | Implementada. O sumário permite baixar e remover texto e ilustrações. |
| Narração offline | Implementada para os níveis escolhidos no download, com reprodução e busca no MP3. |
| Reprodução contínua entre páginas | Implementada como preferência opcional. Avança ao terminar a narração e para no fim do capítulo. |
| Retomada da posição do áudio | Implementada para MP3, por página, nível e revisão. A página reabre pausada no ponto salvo. |
| Modo de leitura imersiva | Implementado. Oculta barras e controles principais e permite restaurá-los. |
| Navegação por gestos | Implementada. Deslize à direita para avançar e à esquerda para voltar. |

A adaptação a diferentes telas e áreas seguras também está implementada. Ainda vale conferir instalação, bloqueio de tela, downloads, retomada e gestos no Safari de um iPhone e no Chrome de um Android reais. O [guia da PWA](PWA.md) reúne o roteiro.

## Fase 2 · Refinamento literário

| Recurso | Situação | Incremento proposto |
| --- | --- | --- |
| Progresso do capítulo | Implementado. O leitor e o audiolivro mostram a página atual e o total, permitem ir direto a uma página e guardam a última posição. | Conferir a apresentação em aparelhos reais. |
| Biblioteca visual com progresso | Implementada. Cada cartão com leitura iniciada mostra o último capítulo e a página consultada. O número segue a ordem editorial. | Conferir a apresentação em aparelhos reais. |
| Capas personalizadas dos livros | Implementadas. A fanfic tem capa própria na biblioteca e no sumário. | O campo opcional `cover` aceita um WebP caso a autora queira trocar a arte de uma obra. |
| Marcadores e cenas favoritas | Implementados. **Favoritos** reúne páginas e trechos com prévia e acesso direto. Os trechos são localizados pelo ID do bloco, inclusive após repaginação. | Conferir a navegação por toque e teclado nos aparelhos reais. |
| Miniaturas de páginas ilustradas | Implementadas. O seletor carrega imagens sob demanda para ilustrações marcadas com `preview: true`. | Selecionar prévias para capítulos novos conforme a intenção editorial. |
| Transição ao folhear | Implementada. O texto e as ilustrações entram com um deslocamento curto na direção da virada. | Conferir em aparelhos reais. O movimento reduzido mantém a troca imediata. Alterações de nível ou tradução também são imediatas. |
| Ornamentos entre cenas | Parcial. Há filigranas no perfil, na biblioteca, no sumário e na abertura do capítulo. | Inserir divisores nos pontos editoriais marcados pela autora. O contrato atual não carrega uma marca de quebra entre blocos. Definir o formato antes de distribuir esse dado. |
| Modo audiolivro dedicado | Implementado com reprodução contínua, retomada, velocidade, temporizador e integração com os controles de mídia do aparelho. Usa as faixas MP3, inclusive as baixadas. | Verificar os controles com a tela bloqueada e com fones em aparelhos reais. |

### Audiolivro dedicado

A tela usa os MP3 atuais e o mesmo player da leitura. Apresenta obra, capítulo, página e nível, com controles para tocar, pausar, buscar na faixa e trocar de página. Um toque inicia a reprodução, que avança automaticamente até o fim do capítulo. O próximo capítulo pode ser aberto pelo link ao final. A faixa abre pausada e recupera a posição exata do MP3.

O temporizador pausa e salva a posição após 15, 30, 45 ou 60 minutos. O prazo permanece ao trocar de página no audiolivro e é cancelado ao sair da tela ou recarregar. O app também confere o horário durante a reprodução e quando a aba muda de visibilidade. Com a suspensão do JavaScript pelo navegador, a pausa pode ocorrer quando a execução for retomada. [MDN sobre atrasos nos temporizadores](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#reasons_for_delays_longer_than_specified)

A integração usa a Media Session API para identificar capítulo e página e encaminhar as ações do aparelho ao mesmo player. Saltos usam o intervalo enviado pelo sistema ou 10 segundos. Anterior e próxima ficam dentro do capítulo e preservam o estado pausado ou tocando. O temporizador também é conferido antes de responder aos controles de mídia. A disponibilidade dos botões e a continuidade em segundo plano dependem do navegador e do sistema. [Media Session API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API)

As miniaturas podem reaproveitar imagens existentes. Divisores literários exigem marcação de cenas aprovada pela autora.

## Fase 3 · Refinamento linguístico

| Recurso | Situação | Incremento proposto |
| --- | --- | --- |
| Painel contextual mais intuitivo | Parcial. O painel já mostra termo, sentido, frase e pronúncia quando disponíveis. | Tornar mais claro o caminho principal para ouvir ou consultar o sentido e verificar a operação com teclado e toque. |
| Comparação rápida entre níveis | Implementada. **Comparar níveis** mostra duas versões do mesmo bloco. O nível da leitura e a posição são preservados ao fechar o painel. | Conferir a legibilidade do painel nos aparelhos reais. |
| Explicações gramaticais opcionais | Pendente. | Projetar notas curtas, sob demanda e ligadas a trechos escolhidos editorialmente. Definir um campo opcional antes de distribuir essas notas. |
| Seleção e tradução de expressões | Implementada para anotações contextualizadas e frases preparadas. Seleções parciais sem tradução própria recebem a tradução rotulada da frase completa. | Refinar a descoberta das expressões e os controles de seleção no celular. |
| Melhorias na pronúncia de palavras | Parcial. O leitor pronuncia palavras, seleções e frases com a voz inglesa do dispositivo. Blocos com marca medida usam a faixa narrada. | Melhorar a seleção automática e a apresentação das pronúncias aprovadas no glossário. |

Os três níveis já estão alinhados por bloco. Suas frases podem ter quantidades e segmentações diferentes.

## Fase 4 · Audiolivro avançado

| Recurso | Situação | Dependência |
| --- | --- | --- |
| Vozes próprias por personagem | Pendente. As faixas atuais usam uma voz de narração. | Identificar falas, aprovar vozes e produzir as faixas afetadas. |
| Sincronização por bloco | Implementada nos capítulos 1 e 2. **Ouvir bloco** busca a posição medida no MP3 do nível selecionado. **Acompanhar texto** usa as mesmas marcas para destacar o bloco. | Medir marcas nos próximos capítulos após finalizar as faixas. |
| Narração com direção emocional | Pendente. | Definir direção editorial, verificar a voz e o formato de síntese e regravar as faixas selecionadas. |
| Pronúncias especiais para nomes fictícios | Parcial. A terminologia pode orientar a leitora por escrito. A narração mantém as pronúncias gravadas nas faixas atuais. | Aprovar pronúncias com a autora e verificar uma voz ou método que as aceite. Corrigir apenas as faixas afetadas. |
| Clipes neurais de vocabulário | Pendente. A voz do dispositivo atende a pronúncia sob demanda. | Selecionar termos por obra, gerar e validar clipes e decidir quais entram no download offline. |

O alinhamento por bloco integra o padrão de entrega da narração. As marcas são medidas sobre cada MP3 final e conferidas antes da publicação. [Procedimento de alinhamento](AUDIO_GENERATION.md#alinhar-os-blocos-ao-mp3-final)

O comando `audio:align` mede os pontos de entrada, gera o relatório por página e nível e aplica as marcas revisadas aos JSONs.
