# Sinew: especificação

Resumo das funcionalidades, da IA, do modelo de dados e do roadmap do projeto.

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
| Início | Treino do dia (ou o treino em andamento), semana atual, "Melhore seu treino" (os 2 pontos mais importantes entre os músculos fora da faixa de 10 a 20 séries no treino salvo, com exercícios para completar; antebraço e adutores por último), último treino, músculo mais atrasado. |
| Treinos | Montar meu treino (modelos ou do zero, com as séries do usuário e prévia do volume no corpo), editor de cada treino (aquecimento, válidas, carga e repetições de cada série, adicionar ou tirar uma série, carga total ou por lado, descanso e observação por exercício; carga de 1 em 1 kg em halter e barra, de 2,5 em máquina e polia), catálogo de 223 exercícios com busca por palavras em qualquer ordem e filtros por músculo e equipamento, exercícios criados pelo usuário, mesmo padrão quando o exercício já está em outro treino, duplicar, reordenar e excluir. |
| Treino pelo celular | Mesmo fluxo do relógio, para quem não tem smartwatch. O descanso não acaba sozinho: ao fim do tempo vibra e conta o tempo a mais até "Iniciar série". Ao terminar um exercício, tela de concluído com a escolha do próximo; exercício concluído não volta. Na última série, "Confirmar e finalizar treino". Ao fim, relatório: tempo de cada exercício, cada série contra a meta (acima, abaixo, na meta), comparação com a última vez e sugestão de subir a carga, que atualiza o treino com um toque; o coach recebe o mesmo relatório. A meta muda a cada série (carga e reps do editor). "Trocar exercício" escolhe o próximo entre os que faltam (máquina ocupada); os concluídos saem da lista e o resumo avisa o que ficou de fora. |
| Histórico | Sessões com cada série. |
| Corpo | Mapa do corpo frente/costas (masculino ou feminino) em dois modos: Planejado (séries por semana do treino salvo) e Feito (séries válidas feitas por semana), foco por músculo com curva de 1RM estimado e projeção pelo ritmo do usuário, evolução (8 semanas atrás, agora e seguindo o plano). Só números: o app nunca desenha previsão de aparência. |
| Coach (IA) | Chat com diagnóstico e proposta de mudança aplicável com um toque. Lê o treino e a dieta juntos: meta da fórmula, consumo registrado nos últimos 14 dias, proteína em g/kg e peso dos últimos 30 dias (functions/src/dietContext.ts). Não muda a meta nem monta cardápio. |
| Dieta (aba própria na barra de baixo) | Sexo, idade, altura, peso, meta, objetivo, atividade, refeições, restrições → calorias e macros por fórmula + refeições sugeridas pela IA. Diário de alimentos com a TACO e a tabela do IBGE dos alimentos consumidos no Brasil (cerca de 2.000 itens, com pratos, pães e preparos), busca por nomes regionais, filtro por categoria e quantidade por medida caseira (1 ovo, 2 pães, 1 fatia) ou em gramas. Produtos de marca vendidos no Brasil (cerca de 23 mil, como La Creme, Milka, Toblerone, Nescau, Oreo), com o valor do rótulo da Open Food Facts (`scripts/gerar-rotulos.js`). Bebidas (refrigerante normal e zero, sucos, energético, isotônico, cerveja) por copo, lata, garrafa e jarra, em ml. Água do dia com botões de copo e garrafa e meta de beber pela EFSA (2,0 L homens, 1,6 L mulheres, ajustável). |
| Perfil | Foto de perfil, dados, pareamento do relógio, medidas, ajustes, conta e privacidade (trocar senha, exportar e apagar dados), sair. |

## Coach de treino

1. Entende o objetivo (grupo muscular + intenção).
2. Backend monta contexto resumido: perfil, treinos, séries válidas por grupo nas últimas 8 semanas, tendência de carga, evolução por exercício, biblioteca de exercícios.
3. Diagnóstico com números.
4. Recomendação com o porquê.
5. Proposta estruturada (adicionar/remover exercícios num treino existente). Só é aplicada se o usuário aprovar (`applyCoachProposal`).

Pontos fortes e fracos são calculados sem IA (`stats.ts`): faixa recomendada de 10 a 20 séries válidas por músculo por semana, com músculo secundário contando 0,5 (remada conta meia série para o bíceps, supino para o tríceps). As telas Corpo e Músculo em foco mostram de onde vem o número ("6 diretas e 8 de apoio") e listam também os exercícios de apoio. Abaixo de 10 ou carga caindo = fraco; carga subindo = forte. Todas as regras e fontes estão em `docs/evidencias.md`.

**Regra de evidência:** o coach só afirma o que está na base de evidências (`functions/src/data/evidence.ts`) ou nos dados do usuário, cita os ids e o backend descarta ids que não existem. As fontes ficam no código e não aparecem na tela; só aparece o aviso quando a resposta não tem base. Fora da base, responde que não há evidência e indica um profissional.

Limites: sem prescrição em caso de dor ou lesão; 30 perguntas por dia por conta.

## Dieta

Tudo por fórmula com fonte (detalhes em `docs/evidencias.md`):
- Basal por Mifflin-St Jeor (Frankenfield 2005); gasto total = basal × PAL da FAO (1,53 / 1,76 / 2,25).
- Perder: déficit para 0,7% do peso por semana (Garthe 2011; Helms 2014). Ganhar: +10% (Iraki 2019).
- Piso de 1500 kcal (homens) e 1200 kcal (mulheres) (diretriz AHA/ACC/TOS 2013).
- Proteína 1,6 g/kg (Morton 2018), 2,2 g/kg no déficit (Helms 2014; ISSN 2017); gordura 25% das calorias (Helms 2014); resto carboidrato.
- Proteína por refeição: meta do dia dividida pelas refeições, com aviso abaixo de 0,4 g/kg (Schoenfeld e Aragon 2018).
- Diário (aba Hoje): busca nos 591 alimentos da TACO com energia analisada, quanto falta de calorias e macros, proteína de cada refeição e "comi o do cardápio".
- Aba Hoje: cada refeição tem um padrão (salvo pelo usuário ou vindo do cardápio da IA) que aparece todo dia; "Comi" marca a refeição e só então ela conta. Mudar a refeição no dia não muda o padrão. "Comi a mais" guarda o que foi comido fora das refeições, só naquele dia. O topo mostra o que já foi comido e onde o dia fecha com o que falta.
- IA com tudo do app: o coach recebe perfil (com idade), cada treino com a carga e as reps de cada série, volume planejado e feito por músculo, últimos treinos, evolução de carga, medidas do corpo (90 dias) e a dieta (meta, consumo marcado de 14 dias, extras, padrões, o dia de hoje, água e peso). O cardápio da IA recebe as refeições padrão e os alimentos mais anotados, para ficar parecido com a rotina.
- Aba Plano: a meta em destaque, a conta "você gasta − déficit = meta", os três macros e a proteína por refeição.
- Ajuste semanal (aba Plano): compara o ritmo real do peso com o alvo e sugere mudar a meta (até 250 kcal por vez). Com o diário preenchido, estima o gasto real pelo balanço. Só muda se o usuário aprovar.
- Cardápio: a IA escolhe combinações de alimentos da TACO; o backend ajusta as gramas de cada refeição para bater calorias e proteína ao mesmo tempo. Cada alimento pode ser trocado por outro da mesma categoria com as mesmas calorias.
- Cada número tem fonte no código (`data/evidence.ts`); a tela não lista as fontes. Aviso fixo: não substitui nutricionista.

## Modelo de dados (Firestore)

| Caminho | Conteúdo |
| --- | --- |
| `users/{uid}` | Perfil |
| `users/{uid}/routines/{id}` | Treinos (divisão) |
| `users/{uid}/sessions/{id}` | Treinos feitos, com cada série |
| `users/{uid}/bodyMetrics/{id}` | Peso e medidas |
| `users/{uid}/diet/current` | Metas, ajustes semanais aprovados e cardápio |
| `users/{uid}/foodLog/{AAAA-MM-DD}` | Diário de alimentos do dia |
| `users/{uid}/exercises/{id}` | Exercícios criados pelo usuário |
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
| `unpairDevice` | callable | Desliga um relógio pareado (o token para de valer) |
| `pairDevice` | HTTP POST | Side Service troca código por token |
| `watchRoutines` | HTTP GET | Relógio busca os treinos |
| `watchSession` | HTTP POST | Relógio envia sessão (idempotente por `localId`) |
| `onSessionWritten` | trigger | Atualiza `stats` semanais: soma ao criar, desconta ao apagar, troca ao editar |

As functions de IA (`coachChat`, `dietSuggest`) pedem a resposta em JSON pela saída estruturada da API (os modelos atuais recusam tool_choice forçado), guardam em cache o system (base de evidências e lista da TACO) e devolvem o uso do limite diário quando a IA falha. A pergunta ao coach só é gravada junto com a resposta.

## Uso offline

- Relógio: sessões em fila no aparelho até o celular estar perto.
- Celular: o treino em andamento fica salvo a cada série (`lib/pending.ts`); perfil, listas, dieta e diário têm cópia local (`lib/offline.ts`), então o app abre sem sinal com os últimos dados. Na web, o Firestore também guarda tudo no IndexedDB.

## Roadmap

1. Fundação: repositório, documento, design, estrutura. ✅
2. Relógio sozinho com os 5 treinos. ✅ (`zeus build` passa; validar no simulador e no Bip 6)
3. Sincronização: Firebase, login, pareamento (e desparear), Side Service. Código pronto, falta configurar o projeto (`docs/publicar.md`).
4. App no celular: onboarding, editor, histórico, corpo, visual novo (telas 01 a 19), ícone e tela de abertura. Código pronto, testado no modo demonstração, inclusive a versão web.
5. Coach de treino. Código pronto, falta a chave da API.
6. Dieta. Código pronto.
7. Uso pessoal: versão web no iPhone (Firebase Hosting) + relógio por `zeus preview`. Passo a passo em `docs/publicar.md`.
8. Abrir para outras pessoas: login Google/Apple, App Check, validação de dados nas regras, política de privacidade, App Store/Play Store, loja Zepp, limites de IA por plano.

## Em aberto

- Exercício de posterior do Lower 2 (hoje está como Stiff, carga a definir).
- Carga do supino reto máquina no Upper.

## Sem internet

A versão web guarda o app no aparelho (service worker gerado por `scripts/gerar-sw.js` no build). Sem sinal, abre e funciona: treino, diário, água, peso e edição de treinos ficam no aparelho e sobem quando a conexão volta. Precisam de internet: coach, cardápio da IA, primeiro login e parear o relógio.
