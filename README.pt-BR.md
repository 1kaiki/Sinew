# Sinew

[![CI](https://github.com/1kaiki/Sinew/actions/workflows/ci.yml/badge.svg)](https://github.com/1kaiki/Sinew/actions/workflows/ci.yml)
[![Demo](https://github.com/1kaiki/Sinew/actions/workflows/demo.yml/badge.svg)](https://1kaiki.github.io/Sinew/)

[English version](README.md)

Criei o Sinew para o meu próprio treino na academia: queria conduzir o treino pelo relógio no pulso e ter um coach que só afirma o que as evidências sustentam.

É um app de musculação em duas partes: o **relógio** (Amazfit Bip 6) conduz o treino na academia, e o **celular** planeja, guarda o histórico e traz um **coach com IA** que analisa a evolução e sugere ajustes de treino e dieta, com base em fontes científicas.

**[Teste a demo online](https://1kaiki.github.io/Sinew/)**: o app do celular em modo demonstração, com dados de exemplo e nada salvo. Melhor no celular ou com o navegador em modo celular.

> Situação: em desenvolvimento. O app do celular funciona de ponta a ponta e o do relógio já roda no meu Amazfit Bip 6, sendo ajustado com o uso real na academia; depois vem o uso pessoal no dia a dia e, por fim, abrir para outras pessoas.

<p>
  <img src="docs/screenshots/treino-demo.gif" width="260" alt="Começando um treino, registrando uma série e o descanso automático">
</p>

<p>
  <img src="docs/screenshots/inicio.png" width="200" alt="Início com o treino do dia">
  <img src="docs/screenshots/treino.png" width="200" alt="Treino em andamento">
  <img src="docs/screenshots/corpo.png" width="200" alt="Mapa do corpo com as séries por músculo">
</p>
<p>
  <img src="docs/screenshots/evolucao.png" width="200" alt="Como cada músculo mudou e para onde vai">
  <img src="docs/screenshots/dieta.png" width="200" alt="Dieta: calorias, macros e diário de alimentos">
  <img src="docs/screenshots/coach.png" width="200" alt="Coach com IA propondo uma mudança no treino">
</p>

Telas do celular capturadas do app rodando em modo demonstração. Telas do app do relógio (`docs/telas`):

<p>
  <img src="docs/telas/20-WatchHome.png" width="160" alt="Início do relógio com o treino do dia">
  <img src="docs/telas/21-WatchSerie.png" width="160" alt="Série no relógio">
  <img src="docs/telas/23-WatchDescanso.png" width="160" alt="Descanso no relógio">
  <img src="docs/telas/24-WatchResumo.png" width="160" alt="Resumo do treino no relógio">
</p>

---

## Funcionalidades

**Relógio (Zepp OS)**
- Conduz o treino com o mínimo de toques: exercício atual, tipo de série, carga e repetições alvo
- Cronômetro da série com frequência cardíaca, descanso automático com vibração, +30 s ou pular
- Resumo no fim: duração, volume, séries, frequência cardíaca média e recordes
- Funciona sem internet e sincroniza quando o celular está por perto

**Celular (Expo + React Native)**
- Montar a própria divisão a partir de modelos ou do zero, com catálogo de mais de 220 exercícios
- Histórico com cada série e o mesmo fluxo de treino pelo celular para quem não tem relógio
- Mapa do corpo (frente e costas) com as séries planejadas e feitas por semana em cada músculo, curva de 1RM estimado e projeção
- Dieta: calorias e macros por fórmulas publicadas, diário de alimentos com a tabela TACO e ajuste semanal que o usuário aprova
- Coach com IA: entende um objetivo em linguagem natural ("quero desenvolver mais meu ombro"), devolve um diagnóstico com números e uma mudança de treino estruturada, aplicada só se o usuário aprovar

**IA que só afirma o que tem base**
O coach só afirma o que está numa base de evidências guardada no código ou nos dados do próprio usuário. Ele cita os ids das fontes e o backend descarta ids que não existem. Fora da base, responde que não há evidência e indica um profissional. Pontos fortes e fracos são calculados sem IA, por regras de volume de treino com fonte.

## Arquitetura

```
Relógio (Device App) ──Bluetooth──> Side Service (dentro do app Zepp) ──HTTPS──> Cloud Functions ──> Firestore
                                                                                      │
App Sinew (Expo) ─────────────────── Firebase SDK ────────────────────────────────────┘
                                                                                      └──> API de IA
```

```
sinew/
├── watch/       Mini app Zepp OS para o Amazfit Bip 6 (JavaScript)
├── mobile/      App do celular (Expo + React Native + TypeScript)
├── functions/   Backend (Firebase Cloud Functions + API da Anthropic)
├── docs/        Especificação, design e roadmap
├── firebase.json, firestore.rules, firestore.indexes.json
```

## Destaques técnicos

- **Segurança desde o início:** cada conta só enxerga os próprios dados (`firestore.rules`); a chave da IA fica só no backend; o pareamento do relógio usa códigos temporários com limite de tentativas por IP; sair da conta apaga os dados do aparelho.
- **Saída estruturada da IA:** as sugestões do coach e da dieta voltam em JSON pela saída estruturada da API, são validadas no servidor, e o limite diário é devolvido quando a chamada falha.
- **Offline primeiro:** o relógio guarda as sessões em fila; o celular salva o treino a cada série e mantém cópia local de perfil, treinos e dieta.
- **Sincronização idempotente:** as sessões enviadas pelo relógio não duplicam (id local), e as estatísticas semanais são atualizadas por um trigger do Firestore ao criar, editar e apagar.
- **130+ testes automatizados** dos cálculos (dieta, volume, 1RM, mapa do corpo), da lógica compartilhada entre app e backend e das regras do backend.

## Tecnologias

- **Relógio:** Zepp OS (JavaScript), Side Service
- **Celular:** Expo, React Native, TypeScript, versão web para a tela de início do iPhone
- **CI/CD:** GitHub Actions roda os testes, a checagem de tipos e o build do backend a cada push, e publica a demo no GitHub Pages
- **Backend:** Firebase Authentication, Cloud Firestore, Cloud Functions, Firebase Hosting
- **IA:** API da Anthropic com saída estruturada

## Rodando localmente

### App do celular em modo demonstração (sem Firebase, dados de exemplo, nada é salvo)

```bash
cd mobile
npm install
npm run demo        # no celular, abra http://IP-DO-PC:8081 na mesma rede Wi-Fi
```

### Relógio

```bash
npm i -g @zeppos/zeus-cli
cd watch
npm install
zeus dev        # simulador
zeus preview    # gera QR Code para instalar no relógio
```

### Testes

```bash
cd mobile && npm test && npx tsc --noEmit
cd functions && npm run build
```

### Colocar no ar

Backend no Firebase, chave da IA, instalação no iPhone e pareamento do relógio, passo a passo: [`docs/publicar.md`](docs/publicar.md).

## Créditos

A lista de exercícios, os grupos musculares e as fotos dos exercícios vêm do [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (domínio público), filtrados para o que existe numa academia comum.

## Autor

**Kaiki Pereira Mariano**: [LinkedIn](https://www.linkedin.com/in/kaiki-mariano) · [GitHub](https://github.com/1kaiki)
