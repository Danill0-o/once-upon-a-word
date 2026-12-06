# Instalação e atualização do Once Upon a Word

## Instalar no celular

Use o endereço HTTPS do projeto no GitHub Pages depois que o manifesto e os ícones estiverem publicados.

- **Android, Chrome.** Abra a página, toque no menu ⋮ e escolha **Instalar app** ou **Adicionar à tela inicial**, conforme a versão do navegador. Abra o Once Upon a Word pelo novo ícone. [Instalação de aplicativos web no Chrome](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)
- **iPhone, Safari.** Abra a página, toque em **Compartilhar** e escolha **Adicionar à Tela de Início**. Ative **Abrir como App da Web** se essa opção aparecer e toque em **Adicionar**. Abra o Once Upon a Word pelo novo ícone. [Instalação de aplicativos web no Safari](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)

## Manifesto e ícones

O perfil e o leitor apontam para o mesmo manifesto. A identidade, a página inicial e o escopo são relativos à pasta do projeto. A prévia serve o manifesto no subcaminho e o workflow do GitHub Pages inclui o manifesto e os ícones na distribuição estática. Os ícones do Chrome têm 192 e 512 px, com uma versão adaptável de 512 px. O ícone da tela inicial do iOS tem 180 px.

## Service worker e política de atualização

O worker é registrado no perfil e no leitor, com escopo na pasta do app. No GitHub Pages, cada publicação identifica o cache da interface pelo SHA do commit. A prévia local usa uma impressão digital dos arquivos. Quando a interface nova estiver pronta, **Atualizar app** aplica a atualização e recarrega a página atual. As outras abas abertas oferecem o mesmo botão para recarregar quando a leitora quiser. Também é possível fechar todas as abas e janelas do app e reabrir. Esse segundo caminho permite sair de uma versão antiga que ainda não oferece o botão. A ativação remove apenas os caches de interface antigos do app e preserva os capítulos baixados. [Ciclo de vida dos service workers](https://web.dev/articles/service-worker-lifecycle)

O catálogo, os índices, a terminologia e os capítulos consultam a rede primeiro. Ao reabrir ou recarregar o leitor com conexão, o catálogo pode trazer capítulos novos e revisões. Se a rede falhar ou exceder o prazo de 4,5 segundos, o worker tenta a cópia da URL exata, incluindo a revisão. Uma leitura já aberta conserva o conteúdo carregado. Uma resposta HTTP 404 ou 410 invalida a cópia correspondente.

## Baixar um capítulo

Com conexão, abra a obra e escolha **Baixar capítulo** no sumário. Texto e ilustrações sempre entram no download. Marque **Simples**, **Intermediário** ou **Integral** para incluir as faixas existentes nesses níveis. Escolha **Salvar para uso offline** e aguarde o indicador **Disponível offline**, que mostra o tamanho salvo. Se for a primeira visita e o leitor pedir, recarregue a página com conexão para o service worker assumir o controle.

Para atualizar a cópia ou mudar os níveis, use **Opções do download** e salve novamente. A cópia anterior permanece disponível até que todos os arquivos da nova cópia sejam salvos. Se o índice online já apontar para uma revisão mais nova e a rede falhar, o leitor pode abrir a revisão baixada com as mídias correspondentes. Use **Remover download** para liberar os arquivos baixados desse capítulo. JSONs consultados durante a leitura podem continuar no cache de navegação.

A narração offline permite pausar e avançar na faixa, inclusive quando o navegador solicita uma parte do MP3. As faixas de níveis que não foram baixados dependem de conexão ou da voz do dispositivo, quando disponível. O navegador pode liberar espaço de armazenamento. O retrato do perfil permanece sujeito ao cache normal do navegador. [Requisições parciais de áudio no service worker](https://web.dev/articles/sw-range-requests)

## Verificação

- Testes automatizados verificam a associação do manifesto nas duas páginas, a resolução dos endereços sob o subcaminho e os formatos e dimensões dos ícones.
- O catálogo passou na validação. A suíte local passou com 40 testes, incluindo falha durante a atualização de um download, remoção e requisições parciais de MP3.
- No Chrome headless, uma cópia do livro demonstrativo sob o subcaminho reabriu offline após a primeira leitura. O leitor descobriu um capítulo novo e uma revisão pela rede. O worker atualizado aguardou o fechamento das abas, ativou com a interface nova e preservou o cache de conteúdo.
- Em aparelhos reais, verificar a presença da ação de instalação, o ícone na tela inicial e a abertura do perfil em modo independente. A partir do ícone, abrir a biblioteca, ler um capítulo e retornar ao perfil. Conferir também se o ícone adaptável permanece legível sob a máscara do Android.
- No Chrome com largura de 390 px, uma cópia demonstrativa com uma imagem própria e um MP3 silencioso foi baixada pela interface. Com a rede desativada, o capítulo reabriu, exibiu texto e imagem, e a faixa pôde ser reproduzida e avançada. Falta repetir em modo avião no Android e no iPhone com narração real, incluindo reabertura pelo ícone.

## Oito etapas mobile concluídas

| Etapa | Comportamento entregue |
| --- | --- |
| 1 · Instalação | Manifesto e ícones próprios para Android e iPhone |
| 2 · Service worker | Escopo do GitHub Pages, atualização após fechar as abas e catálogo consultado pela rede |
| 3 · Download por capítulo | Texto, ilustrações e faixas dos níveis escolhidos, com remoção e substituição segura |
| 4 · Avanço automático | Preferência opcional para continuar a narração na página seguinte do mesmo capítulo |
| 5 · Posição da narração | Retomada pausada do MP3 no segundo salvo, por página, nível e versão da faixa |
| 6 · Modo imersivo | Oculta as barras e restaura os controles mantendo o ponto da leitura |
| 7 · Gestos laterais | Deslizes para navegar sem substituir a seleção, a rolagem vertical e o zoom |
| 8 · Telas e áreas seguras | Perfil, barras, ajuda e ilustrações respeitam os recuos informados pelo aparelho |

Na etapa 8, a altura real da doca passou a reservar espaço no fim da leitura, inclusive quando os controles ocupam mais de uma linha. Em paisagem compacta, o progresso e os botões do MP3 podem compartilhar uma linha. Com até 300 px de altura, cabeçalho e doca acompanham a rolagem da página. O zoom nativo continua disponível. [Áreas seguras na WebKit](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)

O catálogo e os 56 testes passaram. O Chrome foi verificado em 320 × 568, 360 × 640, 390 × 844, 430 × 932, 667 × 320, 568 × 280 e 1024 × 768. O teste usou fonte de 28 px e recuos simulados e conferiu controles de áudio, navegação, ajuda e ilustração ampliada.

### Verificação pendente em aparelhos reais

1. No Chrome para Android e no Safari para iPhone, instalar pelo menu do navegador e abrir pelo ícone. Em retrato e paisagem, conferir entalhe, barra de início, controles, zoom e seleção de palavras.
2. No app instalado, baixar um capítulo com narração, fechar, ativar o modo avião e reabrir. Conferir leitura, imagem, avanço na faixa e a retomada pausada na posição gravada.
3. Testar a narração em sequência com MP3 e com a voz do dispositivo. A continuidade depende da permissão de reprodução e das vozes disponíveis no aparelho. A posição fracionária se aplica ao MP3.
4. Alternar o modo imersivo durante a narração. Testar deslizes dentro da página e os gestos do sistema nas bordas.
5. Após uma publicação autorizada, conferir no GitHub Pages que um capítulo novo aparece ao reabrir com conexão e que uma nova interface entra em uso após fechar as abas antigas. A remoção de cache pelo sistema pode exigir baixar os capítulos novamente.
6. Iniciar um MP3 no audiolivro, bloquear a tela e conferir o capítulo e a página indicados pelo sistema. Testar reprodução e pausa na tela bloqueada e pelos fones. Se houver controles de busca ou troca de faixa, conferir a posição no MP3 e a atualização da página. Repetir em modo avião com um capítulo baixado. Verificar a passagem automática com a tela apagada e o temporizador, inclusive ao reabrir o app após a suspensão. [Controles de mídia do navegador](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setActionHandler)
