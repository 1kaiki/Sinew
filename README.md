# Sinew

[![CI](https://github.com/1kaiki/Sinew/actions/workflows/ci.yml/badge.svg)](https://github.com/1kaiki/Sinew/actions/workflows/ci.yml)
[![Demo](https://github.com/1kaiki/Sinew/actions/workflows/demo.yml/badge.svg)](https://1kaiki.github.io/Sinew/)

[Versão em português](README.pt-BR.md)

I built Sinew for my own training at the gym: I wanted a workout I could run from the watch on my wrist, and a coach that only says what the evidence supports.

It is a strength training app in two parts: the **smartwatch** (Amazfit Bip 6) runs the workout at the gym, and the **phone** plans training, stores history and includes an **AI coach** that analyzes progress and suggests training and diet adjustments, grounded in scientific sources.

**[Try the live demo](https://1kaiki.github.io/Sinew/)**: the phone app in demo mode, with sample data and nothing saved. Best on a phone, or with the browser in mobile view.

> Status: in active development. The phone app runs end to end and the watch app already runs on my Amazfit Bip 6, being refined with real use at the gym; next comes daily personal use, then opening it to other people.

<p>
  <img src="docs/screenshots/treino-demo.gif" width="260" alt="Starting a workout, logging a set and the automatic rest timer">
</p>

<p>
  <img src="docs/screenshots/inicio.png" width="200" alt="Home with today's workout">
  <img src="docs/screenshots/treino.png" width="200" alt="Workout in progress">
  <img src="docs/screenshots/corpo.png" width="200" alt="Body map with weekly sets per muscle">
</p>
<p>
  <img src="docs/screenshots/evolucao.png" width="200" alt="How each muscle changed and where it is heading">
  <img src="docs/screenshots/dieta.png" width="200" alt="Diet: calories, macros and food diary">
  <img src="docs/screenshots/coach.png" width="200" alt="AI coach proposing a training change">
</p>

Phone screens captured from the app running in demo mode. Watch app screens (`docs/telas`):

<p>
  <img src="docs/telas/20-WatchHome.png" width="160" alt="Watch home with the workout of the day">
  <img src="docs/telas/21-WatchSerie.png" width="160" alt="Set on the watch">
  <img src="docs/telas/23-WatchDescanso.png" width="160" alt="Rest timer on the watch">
  <img src="docs/telas/24-WatchResumo.png" width="160" alt="Workout summary on the watch">
</p>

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
- **130+ automated tests** for the calculations (diet, volume, 1RM, body map), the app/backend shared logic and the backend rules.

## Tech stack

- **Watch:** Zepp OS (JavaScript), Side Service
- **Phone:** Expo, React Native, TypeScript, web build for iPhone home screen
- **CI/CD:** GitHub Actions runs the tests, type check and backend build on every push, and publishes the demo to GitHub Pages
- **Backend:** Firebase Authentication, Cloud Firestore, Cloud Functions, Firebase Hosting
- **AI:** Anthropic API with structured output

## Running locally

### Phone app in demo mode (no Firebase, sample data, nothing is saved)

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

### Tests

```bash
cd mobile && npm test && npx tsc --noEmit
cd functions && npm run build
```

### Full setup

Firebase backend, AI key, iPhone install and watch pairing, step by step: [`docs/publicar.md`](docs/publicar.md) (Portuguese).

## Credits

Exercise list, muscle groups and exercise photos come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain), filtered to what exists in a regular gym.

## Author

**Kaiki Pereira Mariano**: [LinkedIn](https://www.linkedin.com/in/kaiki-mariano) · [GitHub](https://github.com/1kaiki)
