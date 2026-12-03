# Sinew

[English version](README.md)

App de musculação em duas partes: o **relógio** (Amazfit Bip 6) conduz o treino na academia, e o **celular** planeja, guarda o histórico e traz um **coach com IA** que analisa a evolução e sugere ajustes de treino e dieta, com base em fontes científicas.

> Situação: em desenvolvimento. O app do celular funciona de ponta a ponta no modo demonstração e o do relógio está pronto para testar no aparelho; depois vem o uso pessoal no dia a dia e, por fim, abrir para outras pessoas.

<p>
  <img src="docs/telas/09-Treinos.png" width="200" alt="Divisão de treinos">
  <img src="docs/telas/02-Treinando.png" width="200" alt="Treino em andamento">
  <img src="docs/telas/06-Corpo.png" width="200" alt="Mapa do corpo com as séries por músculo">
  <img src="docs/telas/13-Coach.png" width="200" alt="Coach com IA">
</p>
<p>
  <img src="docs/telas/08-Evolucao.png" width="200" alt="Evolução">
  <img src="docs/telas/10-Editor.png" width="200" alt="Editor de treino">
  <img src="docs/telas/14-Dieta.png" width="200" alt="Dieta">
  <img src="docs/telas/23-WatchDescanso.png" width="200" alt="Descanso no relógio">
</p>

> As telas acima são a referência de design do app (`docs/telas`).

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
- **Testes** dos cálculos (dieta, volume, 1RM, mapa do corpo), da lógica compartilhada entre app e backend e das regras do backend.

## Tecnologias

- **Relógio:** Zepp OS (JavaScript), Side Service
- **Celular:** Expo, React Native, TypeScript, versão web para a tela de início do iPhone
- **Backend:** Firebase Authentication, Cloud Firestore, Cloud Functions, Firebase Hosting
- **IA:** API da Anthropic com saída estruturada

## Rodando localmente

Passo a passo completo para colocar no ar (Firebase, iPhone, relógio): `docs/publicar.md`.

### App do celular sem Firebase (dados de exemplo, nada é salvo)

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

No app Zepp, ative o modo desenvolvedor: Perfil → Configurações → Sobre → toque 7 vezes no ícone do Zepp. Depois use **Scan** no QR Code do `zeus preview`.

### Backend no Firebase

1. Crie um projeto em console.firebase.google.com (plano Blaze, necessário para Functions).
2. Ative **Authentication → E-mail/senha** e **Firestore**.
3. Registre um app Web e copie as chaves.

```bash
npm i -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc        # coloque o id do projeto
firebase deploy --only firestore
cd functions && npm install
firebase functions:secrets:set ANTHROPIC_API_KEY
npm run deploy
```

Depois troque `SEU-PROJETO` em `watch/app-side/config.js`.

### App do celular com Firebase

```bash
cd mobile
cp .env.example .env      # cole as chaves do app Web do Firebase
npm install
npx expo start
```

### Testes

```bash
cd mobile && npm test
cd mobile && npx tsc --noEmit
cd functions && npm run build
```

## Autor

**Kaiki Pereira Mariano**: [LinkedIn](https://www.linkedin.com/in/kaiki-mariano) · [GitHub](https://github.com/1kaiki)
