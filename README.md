# Xtream Player (módulo TizenBrew)

Leitor IPTV para TVs Samsung (Tizen) com login Xtream Codes.

## Instalar
1. Cria um repositório **público** no GitHub (ex.: `teuuser/tizen-xtream`) e envia estes ficheiros para lá.
2. Na TV: TizenBrew → botão verde → **Add GitHub Module** → `teuuser/tizen-xtream`.
3. Abre "Xtream Player" e mete servidor, utilizador e password.

## Comandos
**Na emissão**
- **◀ ▶**: barra de informação com os canais vizinhos (Agora / A seguir) · **OK** sintoniza
- **▲**: Guia TV (grelha de programação) · **▼**: lista de canais (temáticas | canais)
- **CH+ / CH−**: muda logo de canal · **0–9**: ir para o canal (mostra o nome enquanto escreves)
- **Back**: volta ao canal anterior · **Azul**: favorito
- Se um canal falhar, a barra mostra "Sem sinal" e **OK** tenta outra vez

**Menu** (botão **verde**): menu lateral com Pesquisar · Para si · Guia TV · Explorar · Favoritos · Definições
- **Amarelo**: Explorar · **Vermelho**: Pesquisar · **Back** volta à TV
- Pesquisa com teclado no ecrã (letras e números) e resultados à medida que escreves
- Definições: formato TS/HLS, atualizar canais, limpar histórico, terminar sessão e dados da conta

## Reprodução
Dentro do TizenBrew a app não tem acesso às APIs da Samsung (não há AVPlay).
Por isso reproduz com `mpegts.js` (TS) e `hls.js` (HLS) diretamente ou através do
proxy local (`service/service.js`, porta 8092), e usa o `<video>` nativo como último recurso.
O método que funcionar fica memorizado para o zapping ser mais rápido.

## Design (v2.0)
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
- **Teclado no ecrã** na pesquisa, mais rápido com o comando do que o teclado do sistema.
- **Movimento** (princípios de Emil Kowalski): entradas com *ease-out* < 320 ms, saídas
  instantâneas, só `transform`/`opacity`, nenhuma animação com a tecla premida, e respeita
  `prefers-reduced-motion`.
