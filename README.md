# Xtream Player (módulo TizenBrew)

Leitor IPTV para TVs Samsung (Tizen) com login Xtream Codes.

## Instalar
1. Cria um repositório **público** no GitHub (ex.: `teuuser/tizen-xtream`) e envia estes ficheiros para lá.
2. Na TV: TizenBrew → botão verde → **Add GitHub Module** → `teuuser/tizen-xtream`.
3. Abre "Xtream Player" e mete servidor, utilizador e password.

## Comandos (inspirados na navegação das boxes de operador)
**Na emissão**
- **‹ / ›**: faixa de zapping com o canal anterior/seguinte · **OK** sintoniza
- **▲**: Explorar — o que está a passar, agrupado por temáticas
- **▼**: lista rápida de canais (‹ › muda de temática)
- **CH+ / CH−**: muda logo de canal · **números**: ir para o canal
- **Back**: volta ao canal anterior
- **Azul**: favorito

**Menu** (botão verde): ♥ Favoritos · Para Si · Explorar · TV · ⚙ Definições · 🔍 Pesquisa
- **Amarelo**: Explorar · **Vermelho**: Pesquisa
- Definições: formato TS/HLS, atualizar canais, limpar recentes, sobre, terminar sessão

## Reprodução
Dentro do TizenBrew a app não tem acesso às APIs da Samsung (não há AVPlay).
Por isso reproduz com `mpegts.js` (TS) e `hls.js` (HLS) diretamente ou através do
proxy local (`service/service.js`, porta 8092), e usa o `<video>` nativo como último recurso.
O método que funcionar fica memorizado para o zapping ser mais rápido.
