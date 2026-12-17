# A Day to Remember — Carioca Club 2011 (09/06/2011)

Recriação interativa em 3D (Three.js + WebGL + Web Audio API) da estreia histórica do **A Day to Remember** em São Paulo, realizada na **quinta-feira, 09 de junho de 2011**, no **Carioca Club** (Pinheiros).

## O que o site inclui

- **Palco 3D do Carioca Club a 60 FPS**:
  - Backdrop oficial da turnê 2011 (águia + faixa estrelada + escudo ADTR) pintado proceduralmente em alta resolução.
  - Formação fiel à noite de 09/06/2011: **Kevin Skaff** de regata preta **Orlando #12**, **Neil Westfall** com Les Paul branca, **Joshua Woodard** de camiseta branca no baixo, **Jeremy McKinnon** na frente do palco e **Alex Shelnutt** no praticável de bateria com bumbo ADTR.
  - Duplas de **Marshall 4x12**, torres de box-truss com moving heads, cortinas laterais do Carioca Club, **mezaninos laterais**, blinders brancos, barras de LED verticais e feixes volumétricos em GLSL.
  - **420+ fãs instanciados** com animação de mosh/circle pit, crowdsurfing e telinhas brilhantes de câmeras digitais de 2011 (que viram luzes douradas no bis acústico de *If It Means a Lot to You*).
- **Modo Compare Multi-Câmera (09/06/2011)**:
  - Tela dividida com **registros reais do YouTube** gravados naquela mesma quinta-feira (Mike William, Carolina Gomes, Juan Ricardo, Denis Soares, Daniel Leite, Renato Lima, Jean21Palmeira, marinateixeirars, teeka31, leoosays e Lucio Manoel), sincronizados com as cues de iluminação e mosh do palco 3D.
- **Inside the Pit — Stage Rig (Estúdio Multi-Track)**:
  - Sequenciador Web Audio API de 6 stems (*Kick & Double Bass*, *Snare & China*, *Drop-C Rhythm*, *Lead Octaves*, *Sub Bass & 808*, *Carioca Club Crowd*) com Mute/Solo, edição de passos, soundboard de breakdowns (`Q–F`) e controles de Amp Drive / Cab Cutoff / Reverb.
- **Pronto para compartilhar**:
  - Deep-links por música, câmera e modo Compare (`?track=...&cam=...&compare=1`), Open Graph tags e build estático em `dist/`.

## Rodar localmente

```bash
npm install
npm run dev
```

## Build de produção (Vercel / Netlify / Cloudflare Pages)

```bash
npm run build
```

A pasta `dist/` gerada é 100% estática e pronta para deploy imediato.
