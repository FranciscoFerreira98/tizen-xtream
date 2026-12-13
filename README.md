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

### v2.4.1: som e imagem quando o browser bloqueia o autoplay
No Chrome (testes no PC) o `AudioContext` do som por software nasce suspenso até haver um gesto, e o
`play()` com som é recusado (`NotAllowedError`): a imagem ficava no 1.º frame (`rs4 buf 17s frames 4`) e o som calado.
Agora o som é retomado na primeira tecla/clique e, se o `play()` for recusado, o vídeo arranca sem som e o som
volta no primeiro gesto. Esse bloqueio fazia a app concluir, por engano, que o browser não descodificava MP2
e memorizar o canal como "sem som" para sempre: a v2.4.1 limpa uma vez essa memória (`_mpaBroken` e métodos
`-sem-som`/`-som-mp4`) e um "sem som" memorizado passa a tentar primeiro o som por software.
O `lib/mpegts.js` deixou de rebentar (`notifyBufferedPositionChanged` de null) quando um segmento do *worker*
chega depois de a tentativa ter sido destruída.
Com a imagem já resolvida (v2.4.0), a TV mostrava os canais Full HD uns segundos e depois o `<video>` rebentava
(`appendBuffer … HTMLMediaElement.error attribute is not null`): o som MP2 ia para o SourceBuffer `audio/mpeg`,
que a TV aceita mas não descodifica. Um erro do `<video>` depois de arrancar só religava com o mesmo método, e cada
`appendBuffer` recusado gastava uma das 3 religações (o canal desistia logo). Agora só o primeiro erro conta e, se o
canal tem som MP2 no MSE, religa com o **som por software**, memoriza-o para o canal e marca a TV (`_mpaBroken`);
o "Último erro" mostra a mensagem do `<video>` (`err3 PIPELINE_ERROR_DECODE…`).
Testado com 25 s gravados da SIC Full HD (1080i, MP2) no Chrome, com e sem bloqueio de autoplay, na app inteira
(servidor Xtream falso): imagem logo, som na primeira tecla, 0 erros. A limpeza da cache do jsDelivr passou a ser automática no workflow de tags
(sem ela a TV continuava a receber a versão anterior durante dias).
No Mac (Chrome descodifica o 1080i entrelaçado com o FFmpeg em modo estrito) o RTP 1 Full HD dava
`PIPELINE_ERROR_DECODE` logo no frame a seguir ao I→IDR. As imagens B *leading* que a conversão descarta
são aqui imagens de referência, cada uma com o seu `frame_num`: depois do IDR (`frame_num` 0) o P seguinte
tinha `frame_num` 4, um buraco que o SPS não permite, e as listas de referência e os MMCO do codificador apontavam
para imagens que já não existiam ("reference picture missing", "number of reference frames (0+5) exceeds max").
O `lib/mpegts.js` passou a ligar `gaps_in_frame_num_value_allowed_flag` no SPS (o descodificador cria imagens
"inexistentes" no buraco e o DPB fica igual ao do codificador), e o modelo de DPB conta essas imagens. Se todos os
MMCO de uma imagem apontarem para antes do IDR, ela passa a usar a janela deslizante.
Testado com 20 s gravados do RTP 1 Full HD (1080i, H.264 com B de referência e sem nenhum IDR verdadeiro), passando pelo
demuxer/remuxer do `lib/mpegts.js` e pelo FFmpeg em modo estrito (`err_detect=explode`, como o Chrome): 0 de 635 frames antes, 635 de 635
depois. A partir do 2.º I os frames são idênticos aos do TS original. Em cada nova conversão, 3 frames B (0,12 s)
ficam ligeiramente diferentes porque referenciavam as imagens *leading* descartadas.

### v2.4.0: I-frames sem IDR (a causa real do "sem imagem" nos canais Full HD)
O diagnóstico da v2.3.2 mostrava `v601 k15 campos 601 frames 0/0` com `buf 0.0s`: os pares de campos
estavam certos, mas a TV não guardava **nada** no buffer. O motivo está no Chromium (o browser da TV):
`media/formats/mp4/mp4_stream_parser.cc` ignora a marca de keyframe do MP4 e analisa o próprio vídeo
(`avc.cc`), e só aceita uma imagem como ponto de entrada se o primeiro slice for **IDR** (NAL tipo 5).
O MSE deita fora tudo até aparecer um ponto de entrada. Muitos canais DVB (sobretudo os 1080i) nunca mandam
IDR: usam GOP aberto com I-frames normais e uma SEI *recovery point*. O Chromium só passou a aceitar estes
I-frames em 2025 (`kMediaSourceSeiRecoveryPointKeyframe`), e o browser da TV é mais antigo.
O mesmo acontece no Chrome do PC (reproduzido com um TS 1080i open-GOP cortado a meio, como num direto:
`buf 0.00 · frames 0`).

O `lib/mpegts.js` (procurar `xt-idr`) converte agora esses I-frames em IDR antes de os entregar ao MSE:
- reescreve o cabeçalho dos slices da imagem I (tipo 5, `frame_num` 0, `idr_pic_id`, marcação IDR),
  em CABAC e CAVLC, com imagens progressivas, MBAFF e PAFF (só o primeiro campo passa a IDR);
- renumera o `frame_num` das imagens seguintes a partir do novo IDR;
- descarta as imagens *leading* do GOP aberto (pts anterior ao IDR, que apontam para o GOP anterior) e
  retira os comandos MMCO que apontam para imagens anteriores ao IDR (modelo simples do DPB), para que
  mesmo um descodificador estrito (o do Chromium usa `AV_EF_EXPLODE`) não encontre erros;
- se o canal marca os pontos de entrada com SEI *recovery point*, só converte esses I-frames;
- converte no máximo de 8 em 8 s e nunca quando chegaram IDR verdadeiros nos últimos 10 s.

Testado com x264 open-GOP (progressivo e MBAFF, CABAC e CAVLC) e com 7 ficheiros de conformidade JVT com
campos (`CVPA1_TOSHIBA_B`, `CVFI1_Sony_D`, `CVFI2_Sony_H`, `CAPAMA3_Sand_F`, `CVSE3_Sony_H`,
`CVMP_MOT_FLD_L30_B`, `Sharp_MP_Field_1_B`): a imagem descodificada é igual bit a bit à original e não há
erros com `ffmpeg -err_detect explode`. No Chromium, o TS que antes dava `buf 0.00 · frames 0` passou a
reproduzir (`buf 18.4s · 195 frames · 0 descartados`), com e sem *worker* e com som MP2.
Custo: ~60 ms de CPU por 18 s de vídeo a 6 Mb/s num PC, e só nos canais sem IDR.
O "Último erro" mostra `I→IDR <n>` (conversões), `idr <n>` (IDR verdadeiros) e `falhas <n>`.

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

`lib/mpegts.js` tem alterações locais (procurar `dropAudio`, `mp3InMp4`, `_isISlice`, `frame_mbs_only`, `xt-fields`, `xt-idr`):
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
