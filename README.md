# Xtream Player (módulo TizenBrew)

Leitor IPTV para TVs Samsung (Tizen) com login Xtream Codes.

## Instalar
1. Cria um repositório **público** no GitHub (ex.: `teuuser/tizen-xtream`) e envia estes ficheiros para lá.
2. Na TV: TizenBrew → botão verde → **Add GitHub Module** → `teuuser/tizen-xtream`.
3. Abre "Xtream Player" e mete servidor, utilizador e password.

## Comandos
- **OK**: abrir a lista de canais · na lista, OK reproduz (OK no canal atual fecha a lista)
- **↑/↓ ou CH+/CH−** em ecrã inteiro: mudar de canal (com barra Agora / A seguir)
- **Lista**: ↑/↓ escolher · ←/→ mudar de temática · CH+/CH− página
- **Números**: ir diretamente para o canal
- **Back**: em ecrã inteiro volta ao canal anterior · na lista fecha
- **Info / ← / →**: mostrar a barra do canal
- **Azul**: favorito · **Amarelo**: temáticas · **Verde**: lista · **Vermelho (2×)**: terminar sessão

## Reprodução
Dentro do TizenBrew a app não tem acesso às APIs da Samsung (não há AVPlay).
Por isso reproduz com `mpegts.js` (TS) e `hls.js` (HLS) diretamente ou através do
proxy local (`service/service.js`, porta 8092), e usa o `<video>` nativo como último recurso.
O método que funcionar fica memorizado para o zapping ser mais rápido.
