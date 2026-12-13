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
O método que funcionar fica memorizado **por canal** para o zapping ser mais rápido.

### v2.3.1: vídeo 1080i com campos separados (PAFF)
Com o som já resolvido, o diagnóstico mostrou que a TV também não recebia nenhum frame do vídeo 1080i
(`buf 0.0s frames 0/0`, mesmo sem som). Nos canais DVB entrelaçados é comum cada imagem vir em dois
**campos** separados (PAFF), e o mpegts.js fazia de cada campo uma amostra MP4. A especificação do MP4
(ISO/IEC 14496-15) pede os dois campos na mesma amostra, e o descodificador de hardware da TV é estrito.
O `lib/mpegts.js` lê agora o `field_pic_flag`/`bottom_field_flag` de cada slice e junta os pares de campos
(procurar `xt-fields`); vídeo progressivo e MBAFF ficam iguais. Testado com o ficheiro de conformidade
JVT `CVPA1_TOSHIBA_B` (PAFF). O "Último erro" mostra agora `v<amostras> k<chaves> campos <pares juntos>`.

### v2.3: som MP2 por software (resolve os canais "Full HD")
O diagnóstico mostrou que, dentro do TizenBrew, não há AVPlay (`webapis sem avplay · tizen não`), o browser
da TV diz que aceita `audio/mpeg` mas não descodifica MP2, e o leitor nativo (`<video src>`) também não abre o TS
(`MEDIA_ERR_SRC_NOT_SUPPORTED`). Nenhum caminho da TV toca MP2, por isso a app descodifica-o ela própria —
a mesma abordagem do [rtp2httpd](https://github.com/stackia/rtp2httpd/pull/529):
- o vídeo continua no MSE (mpegts.js, sem faixa de som); o `lib/mpegts.js` entrega os PES de som MP2 e a relação
  entre o tempo do TS e o do `<video>` (também a partir do *worker*);
- `lib/mp2dec.js`: descodificador MPEG-1 Layer II em JavaScript (adaptado do [JSMpeg](https://github.com/phoboslab/jsmpeg),
  MIT; verificado contra o ffmpeg, amostra a amostra); ~1 % de CPU;
- `swaudio.js`: toca o som pela Web Audio, agendado pelo relógio do vídeo (tramas coladas sem cortes,
  cala quando a imagem para, reagenda depois de saltos); a velocidade do vídeo fica sempre 1×;
- ordem: mpegts.js normal → **mpegts.js + som por software** → som em MP4 → nativo → sem som. Depois da primeira
  falha a TV fica marcada e os canais MP2 seguintes vão logo para o som por software (~0,3 s).
"Ambiente" (Definições › Conta) indica `som MP2 por software sim/não` e o formato mostra `mp2 48000 Hz por software`.

### v2.2.1: canais "Full HD" com som MP2
Muitos canais FHD (restreams de DVB, ex.: TVI Full HD) têm vídeo H.264 normal mas **som MPEG (MP2)**.
O mpegts.js entrega esse som num SourceBuffer `audio/mpeg` que a TV aceita mas não descodifica: chegam
dados, a imagem fica à espera do som e nunca arranca. Agora:
- deteta o som MPEG e, se a imagem não arrancar em 5 s, deixa de insistir no mpegts.js/hls.js
  (antes gastava ~46 s em duas tentativas iguais e desistia antes de chegar ao leitor nativo);
- tenta o som dentro de MP4 (se a TV disser que o suporta) e o **leitor nativo** da TV;
- em último caso reproduz **sem som** (com aviso) em vez de ficar sem imagem;
- o que funcionou fica memorizado para esse canal: da segunda vez abre em ~1 s.

`lib/mpegts.js` tem alterações locais (procurar `dropAudio`, `mp3InMp4`, `_isISlice`, `frame_mbs_only`):
ignorar a faixa de som do TS, meter o som MPEG em MP4, tratar I-frames sem IDR (GOP aberto, típico de DVB)
como pontos de entrada quando o TS não traz `random_access_indicator`, e indicar se o vídeo é entrelaçado.

**Diagnóstico** (Definições › Conta; **▶** seleciona o painel e **▲▼** percorre-o quando o erro não cabe no ecrã, cada tentativa numa linha): o formato mostra `1920×1080i25`/`p50` e os codecs; cada tentativa
falhada no "Último erro" traz `[rs… buf …s frames …]` (estado do `<video>`): buffer vazio = frames
descartados; buffer com dados e 0 frames = o descodificador da TV recusa o vídeo. "Ambiente" mostra se há
`webapis`/AVPlay, a versão do Tizen e do Chrome.

### v2.2: canais que ficam a carregar, latência e FHD
- **Nunca fica em loading eterno**: ao fim de 4 s aparece o estado ("A ligar…", tentativa e método);
  aos 12 s um aviso "está a demorar a responder" (**OK** tenta outra vez, **CH ±** muda de canal);
  aos 45 s desiste e a barra mostra "Sem sinal" com a causa provável (servidor sem dados, 403/limite de
  ligações, 404, codec não suportado…).
- **Tempos por tentativa inteligentes**: 9 s sem dados passa ao método seguinte; se já chegam dados,
  dá mais 14 s para aparecer a imagem (antes eram 15 s fixos × 6 métodos ≈ 1 min e meio).
- **Canais FHD**: o buffer para trás do mpegts.js era de 3 min, o que num canal FHD (8–15 Mb/s)
  enchia a memória de vídeo da TV (QuotaExceeded) — agora são 15–30 s, e o hls.js também tem limites.
  Codecs que o MSE da TV não aceita (HEVC/H.265, AC-3/E-AC-3) são detetados logo e o canal passa para o
  **leitor nativo da TV** (o mesmo descodificador de hardware que as outras apps usam), incluindo TS direto;
  se só o som for incompatível, toca sem som em último caso (com aviso).
- **Definições › Leitor**: Automático · Nativo · mpegts.js · hls.js, para forçar o leitor nativo se os
  canais FHD/HEVC continuarem a falhar. O formato detetado (resolução e codecs) aparece em Definições › Conta.
- **Latência e fluidez**: mpegts.js com remux num *worker* (não bloqueia a interface), arranque com buffer
  inicial menor, e sincronização com o direto por ligeira aceleração (1,1×) em vez de saltos; hls.js começa
  na melhor qualidade e o ABR desce se a rede não aguentar.
- **Vigia de reprodução**: se a imagem parar, mostra o spinner, salta buracos no buffer e, ao fim de 12 s,
  volta a ligar (até 3 vezes, depois "Sem sinal").
- **Zapping**: carregar CH várias vezes seguidas só liga ao último canal (evita bloqueios por excesso de ligações);
  a app larga o stream quando vai para segundo plano.
- **Proxy**: ligações keep-alive (segmentos HLS mais rápidos), timeout de ligação de 10 s, nova tentativa
  automática se o servidor fechou a ligação, e já não cai com um erro inesperado.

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
