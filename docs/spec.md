# Forja: especificação

Fonte completa e editável: documento "Forja — Documento do Projeto" no Claude (link no README do autor). Este arquivo é o resumo que fica junto do código.

## Visão

O relógio conduz o treino com o mínimo de toques. O celular planeja, guarda e analisa. A IA transforma um objetivo em linguagem natural ("quero desenvolver mais meu ombro") em diagnóstico com números e numa mudança de treino que o usuário aprova.

Princípios: minimalista, rápido entre séries, offline no relógio, várias contas desde o início.

## Relógio (Amazfit Bip 6, Zepp OS, 390 x 450, API_LEVEL 4.2)

1. Escolher treino: o próximo da sequência em destaque.
2. Tela do exercício: nome, série atual, tipo (preparação ou válida), carga e reps alvo.
3. Série: cronômetro + frequência cardíaca. Botão na tela ou botão físico encerra.
4. Confirmar: carga e reps pré-preenchidas, ajuste com + e −.
5. Descanso automático por tipo de série (padrão 1:00 prep e 2:00 válida). Vibra 10 s antes e no fim. +30 s ou pular.
6. Pular, voltar ou mudar de exercício.
7. Tempo total sempre visível.
8. Resumo: duração, volume, séries, tempo ativo, FC média e recordes.
9. Offline: fila de sessões enviada quando o celular estiver perto.

## Celular

| Área | O que faz |
| --- | --- |
| Conta e onboarding | E-mail e senha. Nome, sexo, nascimento, altura, peso, nível, objetivo, dias por semana. Opção de começar com a divisão modelo. |
| Início | Treino do dia, semana atual, alerta do coach, último treino. |
| Treinos | Editor da divisão: exercícios, séries prep/válidas, descanso, carga e reps alvo. |
| Treino pelo celular | Mesmo fluxo do relógio, para quem não tem Amazfit. |
| Histórico | Sessões com cada série. |
| Progresso | Mapa do corpo (séries válidas/semana por grupo, status forte/ok/fraco), 1RM estimado por exercício, peso corporal. |
| Coach (IA) | Chat com diagnóstico e proposta de mudança aplicável com um toque. |
| Dieta | Sexo, idade, altura, peso, meta, objetivo, atividade, refeições, restrições → calorias e macros por fórmula + refeições sugeridas pela IA. |
| Perfil | Dados, dieta, pareamento do relógio, medidas, sair. |

## Coach de treino

1. Entende o objetivo (grupo muscular + intenção).
2. Backend monta contexto resumido: perfil, treinos, séries válidas por grupo nas últimas 8 semanas, tendência de carga, evolução por exercício, biblioteca de exercícios.
3. Diagnóstico com números.
4. Recomendação com o porquê.
5. Proposta estruturada (adicionar/remover exercícios num treino existente). Só é aplicada se o usuário aprovar (`applyCoachProposal`).

Pontos fortes e fracos são calculados sem IA (`stats.ts`): faixa de referência de 6 a 16 séries válidas por semana (ajustável em `WEEKLY_SETS_REF`). Abaixo da faixa ou carga caindo = fraco; dentro e subindo = forte.

Limites: sem prescrição em caso de dor ou lesão; 30 perguntas por dia por conta.

## Dieta

- Basal por Mifflin-St Jeor; gasto total = basal × fator de atividade.
- Perder: déficit de até ~0,75% do peso por semana (no máximo 25% do gasto). Ganhar: +10%.
- Mínimo de 1500 kcal (masculino) e 1200 kcal (feminino).
- Proteína 2 g/kg (perdendo) ou 1,8 g/kg; gordura 0,8 g/kg; resto carboidrato.
- A IA só monta refeições dentro dessas metas. O backend recalcula as metas.
- Aviso fixo: não substitui nutricionista.

## Modelo de dados (Firestore)

| Caminho | Conteúdo |
| --- | --- |
| `users/{uid}` | Perfil |
| `users/{uid}/routines/{id}` | Treinos (divisão) |
| `users/{uid}/sessions/{id}` | Treinos feitos, com cada série |
| `users/{uid}/bodyMetrics/{id}` | Peso e medidas |
| `users/{uid}/diet/current` | Metas e sugestões da dieta |
| `users/{uid}/coachMessages/{id}` | Conversa com o coach (escrita só pelo backend) |
| `users/{uid}/stats/{semana}` | Séries válidas e volume por grupo, somados a cada sessão (só backend) |
| `pairCodes/{codigo}` | Código de pareamento temporário (só backend) |
| `devices/{token}` | Relógio pareado → uid (só backend) |

## Cloud Functions

| Função | Tipo | Uso |
| --- | --- | --- |
| `coachChat` | callable | Pergunta ao coach |
| `applyCoachProposal` | callable | Aplica proposta aprovada |
| `dietSuggest` | callable | Sugestões de refeições |
| `createPairCode` | callable | Código de 6 dígitos (10 min) |
| `pairDevice` | HTTP POST | Side Service troca código por token |
| `watchRoutines` | HTTP GET | Relógio busca os treinos |
| `watchSession` | HTTP POST | Relógio envia sessão (idempotente por `localId`) |
| `onSessionCreated` | trigger | Atualiza `stats` semanais |

## Roadmap

1. Fundação: repositório, documento, design, estrutura. ✅
2. Relógio sozinho com os 5 treinos. ✅ (validar no simulador e no Bip 6)
3. Sincronização: Firebase, login, pareamento, Side Service. Código pronto, falta configurar o projeto.
4. App no celular: onboarding, editor, histórico, progresso. Código pronto.
5. Coach de treino. Código pronto, falta a chave da API.
6. Dieta. Código pronto.
7. Abrir para outras pessoas: login Google/Apple, APK, TestFlight, loja Zepp, limites de IA por plano.

## Em aberto

- Exercício de posterior do Lower 2 (hoje está como Stiff, carga a definir).
- Carga do supino reto máquina no Upper.
- Faixa de referência de séries por grupo.
