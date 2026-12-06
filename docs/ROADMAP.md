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
| Marcadores e cenas favoritas | Marcadores de página implementados. **Favoritos** reúne as páginas guardadas, com prévia do trecho, número da página e acesso direto. | Permitir marcar e reabrir um bloco específico quando houver necessidade de guardar uma cena com mais precisão. |
| Miniaturas de páginas ilustradas | Pendente. As imagens aparecem em suas posições no leitor e podem ser ampliadas. | Reutilizar a primeira ilustração elegível de cada página, com carregamento sob demanda. A autora decide quando uma imagem de revelação pode aparecer no seletor. |
| Transição ao folhear | Implementada. O texto e as ilustrações entram com um deslocamento curto na direção da virada. | Conferir em aparelhos reais. O movimento reduzido mantém a troca imediata. Alterações de nível ou tradução também são imediatas. |
| Ornamentos entre cenas | Parcial. Há filigranas no perfil, na biblioteca, no sumário e na abertura do capítulo. | Inserir divisores nos pontos editoriais marcados pela autora. O contrato atual não carrega uma marca de quebra entre blocos. Definir o formato antes de distribuir esse dado. |
| Modo audiolivro dedicado | Implementado com controles dedicados, reprodução contínua por capítulo, retomada, velocidade e temporizador. Usa os MP3 existentes, inclusive os baixados para uso offline. | Verificar a reprodução em aparelhos reais e avaliar controles para tela bloqueada. |

### Audiolivro dedicado

A tela usa os MP3 atuais e o mesmo player da leitura. Apresenta obra, capítulo, página e nível, com controles para tocar, pausar, buscar na faixa e trocar de página. Um toque inicia a reprodução, que avança automaticamente até o fim do capítulo. O próximo capítulo pode ser aberto pelo link ao final. A faixa abre pausada e recupera a posição exata do MP3.

O temporizador pausa e salva a posição após 15, 30, 45 ou 60 minutos. O prazo permanece ao trocar de página no audiolivro e é cancelado ao sair da tela ou recarregar. O app também confere o horário durante a reprodução e quando a aba muda de visibilidade. Com a suspensão do JavaScript pelo navegador, a pausa pode ocorrer quando a execução for retomada. [MDN sobre atrasos nos temporizadores](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#reasons_for_delays_longer_than_specified)

Quando houver suporte, integrar título e ações do player com a Media Session API para exibir controles na tela bloqueada e responder aos botões dos fones. A disponibilidade das ações e a continuidade em segundo plano dependem do navegador e do sistema. Testar sobretudo a virada de página com a tela apagada. [Media Session API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API)

As miniaturas e o retorno a um bloco favorito também reaproveitam imagens e IDs existentes, mas pedem mais decisões de interface. Divisores literários exigem marcação de cenas aprovada pela autora. Nenhum desses incrementos de interface precisa de novos MP3.

## Fase 3 · Refinamento linguístico

| Recurso | Situação | Incremento proposto |
| --- | --- | --- |
| Painel contextual mais intuitivo | Parcial. O painel já mostra termo, sentido, frase e pronúncia quando disponíveis. | Tornar mais claro o caminho principal para ouvir ou consultar o sentido e verificar a operação com teclado e toque. |
| Comparação rápida entre níveis | Parcial. As abas trocam de nível na mesma página e preservam o bloco de referência. | Abrir o mesmo bloco em uma segunda versão e permitir fechar a comparação sem perder posição. Usar o alinhamento por bloco. |
| Explicações gramaticais opcionais | Pendente. | Projetar notas curtas, sob demanda e ligadas a trechos escolhidos editorialmente. Definir um campo opcional antes de distribuir essas notas. |
| Seleção e tradução de expressões | Implementada para anotações contextualizadas e frases preparadas. Seleções parciais sem tradução própria recebem a tradução rotulada da frase completa. | Refinar a descoberta das expressões e os controles de seleção no celular. |
| Melhorias na pronúncia de palavras | Parcial. O leitor pronuncia palavras, seleções, frases e blocos com uma voz inglesa escolhida automaticamente no dispositivo. | Melhorar a seleção automática, o ajuste de velocidade e a apresentação de pronúncias aprovadas no glossário. |

Os incrementos mais simples são simplificar o painel e abrir uma comparação de bloco sob demanda. Os três níveis já estão alinhados por bloco. Suas frases podem ter quantidades e segmentações diferentes.

## Fase 4 · Audiolivro avançado

| Recurso | Situação | Dependência |
| --- | --- | --- |
| Vozes próprias por personagem | Pendente. As faixas atuais usam uma voz de narração. | Identificar falas, aprovar vozes e produzir as faixas afetadas. |
| Sincronização por parágrafo | Suporte parcial. O player destaca por `blockId` quando há `cues`, e os capítulos instalados ainda não trazem essas marcas. | Medir e conferir os tempos no MP3 existente. Blocos editoriais e parágrafos nem sempre coincidem. A marcação por parágrafo exige alinhamento adicional nesses casos. |
| Narração com direção emocional | Pendente. | Definir direção editorial, verificar a voz e o formato de síntese e regravar as faixas selecionadas. |
| Pronúncias especiais para nomes fictícios | Parcial. A terminologia pode orientar a leitora por escrito. A narração mantém as pronúncias gravadas nas faixas atuais. | Aprovar pronúncias com a autora e verificar uma voz ou método que as aceite. Corrigir apenas as faixas afetadas. |
| Clipes neurais de vocabulário | Pendente. A voz do dispositivo atende a pronúncia sob demanda. | Selecionar termos por obra, gerar e validar clipes e decidir quais entram no download offline. |

Um piloto de marcação de blocos em uma página é o primeiro teste dessa fase que pode aproveitar o MP3 atual. A revisão deve ouvir as transições e conferir os tempos medidos antes de publicar as marcas.
