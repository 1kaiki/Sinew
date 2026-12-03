# Sinew

[Versão em português](README.pt-BR.md)

A strength training app in two parts: the **smartwatch** (Amazfit Bip 6) runs the workout at the gym, and the **phone** plans training, stores history and includes an **AI coach** that analyzes progress and suggests training and diet adjustments, grounded in scientific sources.

> Status: in active development. The phone app runs end to end in demo mode and the watch app is ready for on-device testing; next comes daily personal use, then opening it to other people.

<p>
  <img src="docs/telas/09-Treinos.png" width="200" alt="Training split">
  <img src="docs/telas/02-Treinando.png" width="200" alt="Workout in progress">
  <img src="docs/telas/06-Corpo.png" width="200" alt="Body map with weekly sets per muscle">
  <img src="docs/telas/13-Coach.png" width="200" alt="AI coach">
</p>
<p>
  <img src="docs/telas/08-Evolucao.png" width="200" alt="Progress over time">
  <img src="docs/telas/10-Editor.png" width="200" alt="Workout editor">
  <img src="docs/telas/14-Dieta.png" width="200" alt="Diet">
  <img src="docs/telas/23-WatchDescanso.png" width="200" alt="Rest timer on the watch">
</p>

> The screens above are the app's design reference (`docs/telas`).

---

## Features

**Watch (Zepp OS)**
- Runs the workout with as few taps as possible: current exercise, set type, target load and reps
- Set timer with heart rate, automatic rest timer with vibration, +30 s or skip
- End-of-workout summary: duration, volume, sets, average heart rate and personal records
- Works fully offline and syncs when the phone is nearby

**Phone (Expo + React Native)**
- Build your own training split from templates or from scratch, with a 220+ exercise catalog
- Workout history with every set, and the same workout flow on the phone for people without a watch
- Body map (front/back) showing planned and completed weekly sets per muscle, estimated 1RM curve and projection
- Diet: calories and macros calculated from published formulas, food diary based on the TACO Brazilian food table, and a weekly adjustment the user approves
- AI coach: understands a goal in plain language ("I want to grow my shoulders"), returns a diagnosis with numbers and a structured training change that is only applied if the user approves

**AI that only says what it can back up**
The coach can only state what is in an evidence base kept in the code or in the user's own data. It cites the ids of its sources and the backend discards any id that does not exist. Outside that base it says there is no evidence and recommends a professional. Strengths and weaknesses are calculated without AI, from training volume rules with sources.

## Architecture

```
Watch (Device App) ──Bluetooth──> Side Service (inside the Zepp app) ──HTTPS──> Cloud Functions ──> Firestore
                                                                                      │
Sinew app (Expo) ─────────────────── Firebase SDK ────────────────────────────────────┘
                                                                                      └──> LLM API
```

```
sinew/
├── watch/       Zepp OS mini app for the Amazfit Bip 6 (JavaScript)
├── mobile/      Phone app (Expo + React Native + TypeScript)
├── functions/   Backend (Firebase Cloud Functions + Anthropic API)
├── docs/        Specification, design and roadmap (Portuguese)
├── firebase.json, firestore.rules, firestore.indexes.json
```

## Technical highlights

- **Security by design:** each account can only read its own data (`firestore.rules`); the AI key lives only in the backend; watch pairing uses short-lived codes with rate limiting per IP; signing out wipes local data from the device.
- **Structured AI output:** coach and diet suggestions come back as JSON through the API's structured output, are validated on the server, and daily usage limits are refunded when the AI call fails.
- **Offline first:** the watch queues sessions; the phone saves the workout after every set and keeps a local copy of profile, routines and diet.
- **Idempotent sync:** sessions sent by the watch are deduplicated by a local id, and weekly stats are updated by a Firestore trigger on create, edit and delete.
- **Tests** for the calculations (diet, volume, 1RM, body map), the app/backend shared logic and the backend rules.

## Tech stack

- **Watch:** Zepp OS (JavaScript), Side Service
- **Phone:** Expo, React Native, TypeScript, web build for iPhone home screen
- **Backend:** Firebase Authentication, Cloud Firestore, Cloud Functions, Firebase Hosting
- **AI:** Anthropic API with structured output

## Running locally

Full deployment guide (Firebase, iPhone, watch): `docs/publicar.md`.

### Phone app without Firebase (demo data, nothing is saved)

```bash
cd mobile
npm install
npm run demo        # on your phone, open http://YOUR-PC-IP:8081 on the same Wi-Fi
```

### Watch

```bash
npm i -g @zeppos/zeus-cli
cd watch
npm install
zeus dev        # simulator
zeus preview    # QR code to install on the watch
```

In the Zepp app, enable developer mode: Profile → Settings → About → tap the Zepp icon 7 times. Then use **Scan** on the QR code from `zeus preview`.

### Firebase backend

1. Create a project at console.firebase.google.com (Blaze plan, required for Functions).
2. Enable **Authentication → Email/password** and **Firestore**.
3. Register a Web app and copy its config.

```bash
npm i -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc        # set your project id
firebase deploy --only firestore
cd functions && npm install
firebase functions:secrets:set ANTHROPIC_API_KEY
npm run deploy
```

Then replace `SEU-PROJETO` in `watch/app-side/config.js`.

### Phone app with Firebase

```bash
cd mobile
cp .env.example .env      # paste the Firebase Web app config
npm install
npx expo start
```

### Tests

```bash
cd mobile && npm test
cd mobile && npx tsc --noEmit
cd functions && npm run build
```

## Author

**Kaiki Pereira Mariano**: [LinkedIn](https://www.linkedin.com/in/kaiki-mariano) · [GitHub](https://github.com/1kaiki)
