# Xtream Player (módulo TizenBrew)

Leitor IPTV para TVs Samsung (Tizen) com login Xtream Codes.

## Instalar
1. Cria um repositório **público** no GitHub (ex.: `teuuser/tizen-xtream`) e envia estes ficheiros para lá.
2. Na TV: TizenBrew → botão verde → **Add GitHub Module** → `teuuser/tizen-xtream`.
3. Abre "Xtream Player" e mete servidor, utilizador e password.

## Comandos
Tudo funciona só com o **Smart Remote** (o comando sem números nem teclas coloridas):
setas, **OK**, **Back**, **CH ∧/∨** e **▶‖**.

**Na emissão**
- **OK**: barra de informação (Agora / A seguir e canais vizinhos)
- **◀ ▶**: percorrer os canais na barra · **OK** sintoniza
- **▼** na barra: ações (Favorito · Canal anterior · Guia TV · Lista · Pesquisar · Menu)
- **▲**: Guia TV · **▼** (sem barra): lista de canais (temáticas | canais)
- **CH ∧/∨**: muda logo de canal · **▶‖**: volta ao canal anterior
- **Back**: abre o menu · se um canal falhar, a barra mostra "Sem sinal" e **OK** tenta outra vez

**Manter OK carregado** em qualquer canal (barra, lista, guia, menu): opções do canal
(Ver agora · Adicionar/remover dos favoritos · Ver no Guia TV · Voltar ao canal anterior).

**Menu**: menu lateral com Pesquisar · Para si · Guia TV · Explorar · Favoritos · Definições · Sair
- **Back** volta à TV · **Sair** pede confirmação
- Pesquisa com teclado no ecrã: escreve o nome **ou o número** do canal (o número exato aparece primeiro)

**Atalhos opcionais** (comandos com números/cores, ou o teclado virtual do botão **123**):
números vão ao canal · verde menu · amarelo Explorar · vermelho Pesquisar · azul favorito.

## Reprodução
Dentro do TizenBrew a app não tem acesso às APIs da Samsung (não há AVPlay).
Por isso reproduz com `mpegts.js` (TS) e `hls.js` (HLS) diretamente ou através do
proxy local (`service/service.js`, porta 8092), e usa o `<video>` nativo como último recurso.
O método que funcionar fica memorizado para o zapping ser mais rápido.

## Design (v2.1)
Interface refeita a partir das guias de design para TV (Android TV / Google TV, Fire TV,
Samsung Tizen, Apple tvOS "live viewing apps") e do que funciona nas apps de TV em direto:
- **Distância de 3 m**: texto mínimo de 24 px, corpo de 28–32 px, títulos de 44 px ou mais.
- **Margem segura de 5 %** (96 px nas laterais, 54 px em cima e em baixo).
- **Tema escuro**, com superfícies quase opacas (sem `backdrop-filter`, que pesa nos CPUs das TVs)
  e um só acento azul; o vermelho fica reservado para "em direto" e erros.
- **Foco inconfundível**: cartões crescem com aro branco, listas e botões invertem para branco.
  Dá para saber onde está o foco mesmo depois de desviar o olhar.
- **Em direto primeiro**: o canal atual, o programa e a hora estão sempre visíveis, e voltar à
  emissão é sempre um Back de distância.
- **Navegação previsível**: menu lateral que se expande ao receber foco (padrão Google TV),
  linha com foco fixa no topo, a posição em cada separador é lembrada.
- **Só setas + OK + Back**: nenhuma função depende de números ou teclas coloridas (requisito da Samsung
  para o Smart Remote); opções extra com OK mantido (padrão Android TV) e ações visíveis na barra de informação.
- **Teclado no ecrã** na pesquisa, mais rápido com o comando do que o teclado do sistema.
- **Movimento** (princípios de Emil Kowalski): entradas com *ease-out* < 320 ms, saídas
  instantâneas, só `transform`/`opacity`, nenhuma animação com a tecla premida, e respeita
  `prefers-reduced-motion`.
