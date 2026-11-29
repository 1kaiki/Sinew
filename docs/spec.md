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
| Início | Treino do dia (ou o treino em andamento), semana atual, último treino, músculo mais atrasado. |
| Treinos | Editor da divisão: exercícios, séries prep/válidas, descanso, carga e reps alvo. |
| Treino pelo celular | Mesmo fluxo do relógio, para quem não tem Amazfit. |
| Histórico | Sessões com cada série. |
| Corpo | Mapa do corpo frente/costas (masculino ou feminino) pintado pelas séries válidas por semana de cada músculo, foco por músculo com curva de 1RM estimado e projeção pelo ritmo do usuário, evolução (8 semanas atrás, agora e seguindo o plano). Só números: o app nunca desenha previsão de aparência. |
| Coach (IA) | Chat com diagnóstico e proposta de mudança aplicável com um toque. |
| Dieta | Sexo, idade, altura, peso, meta, objetivo, atividade, refeições, restrições → calorias e macros por fórmula + refeições sugeridas pela IA. |
| Perfil | Dados, dieta, pareamento do relógio, medidas, ajustes, fontes, conta e privacidade (trocar senha, exportar e apagar dados), sair. |

## Coach de treino

1. Entende o objetivo (grupo muscular + intenção).
2. Backend monta contexto resumido: perfil, treinos, séries válidas por grupo nas últimas 8 semanas, tendência de carga, evolução por exercício, biblioteca de exercícios.
3. Diagnóstico com números.
4. Recomendação com o porquê.
5. Proposta estruturada (adicionar/remover exercícios num treino existente). Só é aplicada se o usuário aprovar (`applyCoachProposal`).

Pontos fortes e fracos são calculados sem IA (`stats.ts`): faixa recomendada de 10 a 20 séries válidas por músculo por semana, com músculo secundário contando 0,5. Abaixo de 10 ou carga caindo = fraco; carga subindo = forte. Todas as regras e fontes estão em `docs/evidencias.md`.

**Regra de evidência:** o coach só afirma o que está na base de evidências (`functions/src/data/evidence.ts`) ou nos dados do usuário, cita os ids e o app mostra as fontes. Fora da base, responde que não há evidência e indica um profissional.

Limites: sem prescrição em caso de dor ou lesão; 30 perguntas por dia por conta.

## Dieta

Tudo por fórmula com fonte (detalhes em `docs/evidencias.md`):
- Basal por Mifflin-St Jeor (Frankenfield 2005); gasto total = basal × PAL da FAO (1,53 / 1,76 / 2,25).
- Perder: déficit para 0,7% do peso por semana (Garthe 2011; Helms 2014). Ganhar: +10% (Iraki 2019).
- Piso de 1500 kcal (homens) e 1200 kcal (mulheres) (diretriz AHA/ACC/TOS 2013).
- Proteína 1,6 g/kg (Morton 2018), 2,2 g/kg no déficit (Helms 2014; ISSN 2017); gordura 25% das calorias (Helms 2014); resto carboidrato.
- Cardápio: a IA escolhe alimentos da TACO e gramas; o backend calcula calorias e macros pela TACO e ajusta as quantidades para bater a meta.
- O app mostra as fontes de cada número. Aviso fixo: não substitui nutricionista.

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
| `users/{uid}/devices/{id}` | Relógios pareados e último sync, sem o token (só backend) |
| `users/{uid}/limits/{dia}` | Contador diário de uso da IA (só backend) |
| `pairCodes/{codigo}` | Código de pareamento temporário (só backend) |
| `pairAttempts/{ip}` | Erros de código por IP, contra tentativa e erro (só backend) |
| `devices/{token}` | Relógio pareado → uid (só backend) |

## Cloud Functions

| Função | Tipo | Uso |
| --- | --- | --- |
| `coachChat` | callable | Pergunta ao coach |
| `applyCoachProposal` | callable | Aplica ou recusa uma proposta |
| `dietSuggest` | callable | Cardápio de exemplo (10 por dia por conta) |
| `exportMyData` | callable | Exporta todos os dados do usuário |
| `deleteAccount` | callable | Apaga a conta e todos os dados |
| `createPairCode` | callable | Código de 6 dígitos (10 min) |
| `pairDevice` | HTTP POST | Side Service troca código por token |
| `watchRoutines` | HTTP GET | Relógio busca os treinos |
| `watchSession` | HTTP POST | Relógio envia sessão (idempotente por `localId`) |
| `onSessionCreated` | trigger | Atualiza `stats` semanais |

## Roadmap

1. Fundação: repositório, documento, design, estrutura. ✅
2. Relógio sozinho com os 5 treinos. ✅ (validar no simulador e no Bip 6)
3. Sincronização: Firebase, login, pareamento, Side Service. Código pronto, falta configurar o projeto.
4. App no celular: onboarding, editor, histórico, corpo, visual novo (telas 01 a 19). Código pronto, testado no modo demonstração.
5. Coach de treino. Código pronto, falta a chave da API.
6. Dieta. Código pronto.
7. Abrir para outras pessoas: login Google/Apple, APK, TestFlight, loja Zepp, limites de IA por plano.

## Em aberto

- Exercício de posterior do Lower 2 (hoje está como Stiff, carga a definir).
- Carga do supino reto máquina no Upper.
