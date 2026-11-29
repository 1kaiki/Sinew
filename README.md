# Sinew

App de musculação em duas partes: o **relógio** (Amazfit Bip 6) conduz o treino na academia, e o **celular** planeja, guarda o histórico e traz um **coach com IA** que analisa a evolução e sugere ajustes de treino e dieta.

```
sinew/
├── watch/       Mini app Zepp OS para o Amazfit Bip 6 (JavaScript)
├── mobile/      App do celular (Expo + React Native + TypeScript)
├── functions/   Backend (Firebase Cloud Functions + API do Claude)
├── docs/        Especificação, design e roadmap
├── firebase.json, firestore.rules, firestore.indexes.json
```

## Como as partes conversam

```
Relógio (Device App) ──Bluetooth──> Side Service (dentro do app Zepp) ──HTTPS──> Cloud Functions ──> Firestore
                                                                                      │
App Sinew (Expo) ─────────────────── Firebase SDK ────────────────────────────────────┘
                                                                                      └──> API do Claude
```

- O relógio funciona **sozinho** (treinos ficam salvos nele) e sincroniza quando o celular está por perto.
- Cada conta só enxerga os próprios dados (`firestore.rules`).
- A chave da IA fica só no backend.

## Rodando

### 1. Relógio (dá pra usar antes de tudo)

```bash
npm i -g @zeppos/zeus-cli
cd watch
npm install
zeus dev        # simulador
zeus preview    # gera QR Code para instalar no relógio
```

No app Zepp, ative o modo desenvolvedor: Perfil → Configurações → Sobre → toque 7 vezes no ícone do Zepp. Depois use **Scan** no QR Code do `zeus preview`.

Sem parear, o relógio usa os treinos de `watch/utils/routines.js` (gerado a partir de `mobile/src/data/seed.ts` com `npm run sync-routines`).

### 2. Firebase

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

### 3. Celular

```bash
cd mobile
cp .env.example .env      # cole as chaves do app Web do Firebase
npm install
npx expo start
```

Abra com o Expo Go ou um development build.

Para ver o app sem Firebase, com dados de exemplo (nada é salvo):

```bash
EXPO_PUBLIC_DEMO=1 npx expo start
```

### Testes

```bash
cd mobile && npm test        # contas: dieta, volume, 1RM, mapa do corpo, cópias app x backend
cd mobile && npx tsc --noEmit
cd functions && npm run build
```

### 4. Parear o relógio

App Sinew → Perfil → Parear relógio → gerar código → app Zepp → Sinew → Configurações → digitar o código.

## Documentação

- `docs/spec.md`: funcionalidades, IA, modelo de dados e roadmap
- `docs/design.md`: direções visuais e tokens
