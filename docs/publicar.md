# Sinew: colocar no ar para uso pessoal

Passo a passo para usar o Sinew no iPhone e no Amazfit Bip 6 com uma conta de verdade. Faça na ordem: cada parte depende da anterior.

Tempo estimado: umas 2 horas na primeira vez.

## Antes de começar

- **Expo Go não serve.** O Expo Go da App Store para no SDK 54, e o Sinew usa o SDK 58 (documentação do Expo: "Expo Go on the Apple App Store stops at SDK 54"). No iPhone, o caminho grátis é a versão web (parte 4).
- **Custos.** O Firebase precisa do plano Blaze (cartão cadastrado). Para uma pessoa, o uso deve ficar dentro da cota grátis. A API da Anthropic é paga por uso: cada pergunta ao coach ou cardápio custa poucos centavos de dólar (estimativa; confira no console depois dos primeiros dias). O app já limita 30 perguntas e 10 cardápios por dia.
- **Segredos.** A chave da Anthropic e o `.env` nunca vão para o Git nem para o chat. Você digita direto no terminal.

## 1. Projeto Firebase (no navegador)

1. Acesse console.firebase.google.com → **Criar projeto**. Anote o **id do projeto** (ex.: `sinew-kaiki`). Pode desligar o Google Analytics.
2. **Fazer upgrade** para o plano **Blaze**. Logo em seguida: Google Cloud Console → Faturamento → **Orçamentos e alertas** → crie um alerta de R$ 20 por mês. Ele só avisa, não bloqueia, mas garante que nenhuma surpresa passa despercebida.
3. **Authentication** → Começar → **E-mail/senha** → Ativar.
4. **Firestore Database** → Criar banco → local **`southamerica-east1` (São Paulo)** → modo produção. A região não muda depois.
5. Engrenagem → **Configurações do projeto** → Seus apps → ícone **Web** (`</>`) → nome "Sinew" → registrar. **Não** marque Hosting nessa tela. Deixe aberta a tela com o `firebaseConfig`: você vai copiar esses valores no passo 3.

## 2. Chave da Anthropic (no navegador)

1. Acesse console.anthropic.com → Billing → coloque crédito (o mínimo já serve para meses de uso pessoal).
2. Em **Limits**, defina um limite mensal de gasto.
3. **API Keys** → Create Key. Copie a chave (começa com `sk-ant-`). Ela só aparece uma vez.

## 3. Configurar o projeto (no terminal do VS Code)

Na raiz do repositório:

```bash
npm i -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc
```

Abra o `.firebaserc` e troque `SEU-PROJETO-FIREBASE` pelo id do projeto.

App do celular:

```bash
cp mobile/.env.example mobile/.env
```

Abra o `mobile/.env` e cole os valores do `firebaseConfig` do passo 1.5 (`apiKey` → `EXPO_PUBLIC_FIREBASE_API_KEY`, e assim por diante). Esses valores identificam o projeto, não são senha; quem protege os dados são as regras do Firestore.

Backend:

```bash
cp functions/.env.example functions/.env
firebase functions:secrets:set ANTHROPIC_API_KEY
```

O segundo comando pede a chave: cole a `sk-ant-...` ali, não no chat. Ela fica guardada no Secret Manager do Google, nunca no código.

Relógio: em `watch/app-side/config.js`, troque `SEU-PROJETO` pelo id do projeto.

## 4. Publicar (terminal)

```bash
firebase deploy
```

Um comando publica tudo:

| O quê | De onde | Para quê |
| --- | --- | --- |
| Regras e índices do Firestore | `firestore.rules`, `firestore.indexes.json` | cada conta só vê os próprios dados |
| Cloud Functions | `functions/` (compila antes) | coach, cardápio, relógio, conta |
| Versão web do app | `mobile/` (gera a build web antes) | o app no iPhone |

A primeira vez demora (5 a 10 minutos) e pode pedir para ativar algumas APIs do Google Cloud: responda sim. No fim aparece a **Hosting URL**, algo como `https://sinew-kaiki.web.app`.

Se der erro, copie a mensagem e me mande.

## 5. Instalar no iPhone

1. Abra a Hosting URL no **Safari** (precisa ser o Safari).
2. Botão Compartilhar → **Adicionar à Tela de Início** → Adicionar.
3. Abra pelo ícone do Sinew ("s" branco no quadrado azul). Ele abre em tela cheia, sem a barra do Safari.
4. Crie a conta e faça o cadastro.

O que muda em relação a um app nativo:
- Não vibra no fim do descanso (o Safari não permite). O relógio vibra normalmente.
- A tela pode apagar durante o treino. As séries ficam salvas a cada uma: é só reabrir que o treino continua.
- Funciona sem sinal na academia: o app abre com os últimos dados e envia quando a conexão voltar.

Toda vez que você rodar `firebase deploy` de novo, o app no iPhone atualiza sozinho ao abrir.

## 6. Relógio

Pré-requisito: modo desenvolvedor no app Zepp (Perfil → Configurações → Sobre → toque 7 vezes no ícone do Zepp).

```bash
npm i -g @zeppos/zeus-cli
cd watch
npm install
zeus login
zeus dev
```

- `zeus dev` abre o simulador. Escolha o **Amazfit Bip 6**. Teste: escolher treino, fazer uma série, descanso, resumo. Se algo der erro, copie o log do terminal e me mande.
- O `zeus build` já roda sem erro e gera o pacote para telas de 390x450, que é a tela do Bip 6.
- Se o `zeus dev` ou o `zeus preview` reclamarem do `appId`: em console.zepp.com crie um Mini Program, copie o App ID e troque o `1099001` em `watch/app.json`. O número que está lá foi um provisório escolhido por nós.

No relógio de verdade:

```bash
zeus preview
```

No app Zepp: Perfil → modo desenvolvedor → **Scan** → leia o QR Code. O Sinew instala no Bip 6 e fica instalado.

Parear: no Sinew (iPhone) → Perfil → Parear relógio → Gerar código → no app Zepp: Perfil → seu relógio → Sinew → Configurações → digite o código.

## 7. Conferir se tudo funciona

| Teste | Como | Deu certo se |
| --- | --- | --- |
| Conta | criar conta, sair, entrar de novo | volta para o início com seus dados |
| Treino pelo celular | fazer 2 séries e encerrar | aparece no histórico |
| Sem sinal | modo avião, fechar e abrir o app | os treinos aparecem; um treino feito offline sobe ao voltar a internet |
| Coach | perguntar "Quais são meus pontos fracos?" | responde com fontes; se der erro, a mensagem diz o motivo |
| Cardápio | Dieta → Cardápio → gerar | refeições com alimentos da TACO |
| Relógio | treino no Bip 6 com o celular perto | a sessão aparece no histórico do app |
| Desparear | Parear relógio → Desparear | o relógio para de sincronizar |

Se o coach ou o cardápio falharem, veja os logs:

```bash
firebase functions:log --only coachChat
firebase functions:log --only dietSuggest
```

## Depois: app nativo (opcional)

Se sentir falta da vibração ou quiser o app na App Store: conta Apple Developer (US$ 99 por ano), depois `npx eas-cli@latest build --platform ios` e instalação pelo TestFlight. Não precisa de Mac. O código já está pronto para isso (ícone, tela de abertura, bundle `com.kaiki.sinew`).
