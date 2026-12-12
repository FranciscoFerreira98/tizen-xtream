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

## Movimento e UX para TV (v1.0.3)
Baseado nas guias de TV (Android TV, Fire TV, Samsung — foco sempre visível, navegação
previsível em 4 direções, feedback imediato ao OK) e nos princípios de animação do Emil Kowalski:
- Painéis entram com *ease-out* forte (`cubic-bezier(0.23, 1, 0.32, 1)`), sempre < ~300 ms; saídas instantâneas.
- Só `transform` e `opacity` (GPU), para fluidez nos processadores das TVs.
- Navegação com as setas quase sem animação (foco "assenta" em 140 ms) e **nenhuma** com a tecla premida.
- OK dá um pequeno "press" (scale 0.97). O spinner só aparece se o carregamento demorar.
- Respeita `prefers-reduced-motion`.
