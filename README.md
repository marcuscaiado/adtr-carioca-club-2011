# A Day to Remember — Carioca Club 2011 (09/06/2011)

Recriação interativa em 3D (**Three.js + WebGL + Web Audio API**) da estreia histórica do **A Day to Remember** em São Paulo — **quinta-feira, 09 de junho de 2011**, no **Carioca Club** (Pinheiros).

Originalmente, a banda faria apenas um show em São Paulo no sábado (11/06/2011), mas os ingressos esgotaram semanas antes e a X Live Music abriu esta data extra na quinta-feira (09/06), que na prática se tornou o primeiro show da banda na capital paulista.

## Destaques

- **Palco 3D do Carioca Club a 60 FPS**:
  - Backdrop oficial da turnê 2011 (*What Separates Me from You* — águia + faixa estrelada + escudo ADTR) pintado proceduralmente em alta resolução.
  - Formação esculpida anatomicamente com roupas fiéis aos registros daquela noite: **Kevin Skaff** na regata preta **Orlando #12**, **Neil Westfall** com Les Paul branca, **Joshua Woodard** de camiseta branca no baixo, **Jeremy McKinnon** na frente do palco e **Alex Shelnutt** no praticável de bateria com bumbo ADTR.
  - Stacks **Marshall 4x12**, torres de box-truss com moving heads, cortinas laterais, parede de madeira lateral, faixa **`www.cariocaclub.com.br`** na frente do palco, mezaninos, sombras reais (`PCFSoftShadowMap`), feixes volumétricos em GLSL e **420+ silhuetas instanciadas** com mosh/circle pit, crowdsurfing e telinhas de câmeras de 2011.
- **Modo Compare Split-Screen com Auto POV 3D Calibrado**:
  - Tela dividida com os **registros reais de fãs de 09/06/2011** (múltiplas câmeras de Mike William, Carolina Gomes, Juan Ricardo, Denis Soares, Daniel Leite, Renato Lima, Jean21Palmeira, marinateixeirars, teeka31, leoosays e Lucio Manoel).
  - Cada câmera tem posição, altura e zoom óptico (`FOV`) calibrados à perspectiva real do fã (ex.: **Mike William no Mezanino Direito**, **Carolina Gomes na Pista Centro**, **Juan Ricardo na Grade**). Ao trocar de câmera, o palco 3D voa automaticamente para o ângulo daquele fã.
- **Duas Formas de Ouvir (`Ao Vivo` | `Estúdio`) + Inside the Pit (Real 6-Stem Studio)**:
  - **Ao Vivo 2011:** toca os MP4s locais preservados (com fallback automático para YouTube IFrame em deploys estáticos).
  - **Estúdio (6 Stems):** quando configurada a pasta local de stems (`ADTR_STEMS_DIR`), toca os **6 stems isolados em sincronismo travado** (`Vocais`, `Guitarra`, `Baixo`, `Bateria`, `Piano e Teclados`, `Outros`) com Mute/Solo/Fader, medidores VU individuais, analisador de espectro FFT ao vivo e iluminação 3D reativa a cada instrumento.
- **Pronto para Compartilhar**:
  - Deep-links por música, câmera, modo Compare e fonte de áudio (`?track=...&cam=...&compare=1&audio=stems`), Open Graph tags e workflow pronto para GitHub Pages.

## Setlist Reconstruído (09/06/2011)

`00` Intro / Abertura · `01` Sticks & Bricks · `02` The Danger in Starting a Fire · `03` A Shot in the Dark · `04` My Life for Hire · `05` I'm Made of Wax, Larry, What Are You Made Of? · `06` All Signs Point to Lauderdale · `07` All I Want · `08` Mr. Highway's Thinking About the End · `09` 2nd Sucks · `10` Fast Forward to 2012 · `11` You Should've Killed Me When You Had the Chance · `12` Monument · `13` Since U Been Gone · `14` You Be Tails, I'll Be Sonic · `15` Have Faith in Me · `16` If It Means a Lot to You (Bis) · `17` The Downfall of Us All (Encerramento)

## Rodar localmente

```bash
npm install
npm run dev
```

### Mídia local opcional (MP4s e Stems)
- Coloque os MP4s ao vivo em `media/mp4/` (ignorado pelo Git) para streaming local HTTP `206` com fallback automático para YouTube.
- Para ativar os 6 stems reais de estúdio no **Inside the Pit**, crie `.env.local` apontando para a sua pasta de stems:
  ```env
  ADTR_STEMS_DIR=/caminho/para/A Day To Remember - Stems
  ```

## Build de produção

```bash
npm run build
```
