# Sinew: design

As telas desenhadas estão em `docs/telas/` (01 a 19 celular, 20 a 24 relógio). O código deve ficar igual a elas. Canvas editável: "Forja — Design do app (Aço)". As imagens foram desenhadas quando o app ainda se chamava Forja; o nome atual é Sinew.

## Ideia central

O app gira em torno do **corpo do usuário**: um mapa muscular (masculino ou feminino, conforme o cadastro) que pinta cada músculo pelo quanto ele está sendo treinado. Ele aparece na aba **Corpo**, no treino do dia, em cada treino da lista, no resumo e no coach.

- **Seu corpo** (06): frente e costas, cores por status, cartão do músculo tocado.
- **Músculo em foco** (07): números do músculo, força com projeção pontilhada, exercícios e botão para o coach.
- **Evolução** (08): 8 semanas atrás, agora e em 4 semanas seguindo o plano.
- **Regra:** a projeção é só de números (séries, carga). O app **nunca** desenha uma previsão da aparência do corpo.

Biblioteca: `react-native-body-highlighter` (MIT; masculino/feminino, frente/costas, toque nos músculos, usa react-native-svg). O ombro é uma área só: na frente representa anterior + lateral, nas costas representa posterior.

| Grupo do app | slug da biblioteca |
| --- | --- |
| peito | chest |
| costas | upper-back (frente: nada) |
| ombro-anterior, ombro-lateral | deltoids (vista de frente) |
| ombro-posterior | deltoids (vista de costas) |
| biceps / triceps / antebraco | biceps / triceps / forearm |
| quadriceps / posterior-coxa / gluteo / adutores / panturrilha | quadriceps / hamstring / gluteal / adductors / calves |
| abdomen | abs, obliques |

## Tema "Aço" (claro + palco escuro)

| Token | Valor | Uso |
| --- | --- | --- |
| bg | `#F4F5F7` | fundo das telas claras |
| surface | `#FFFFFF` | cartões |
| border | `#E4E6EB` | bordas de 1 px |
| text / muted / faint | `#0E1116` / `#5B6170` / `#6B7280` | textos |
| accent | `#2F5BFF` | ação principal, séries válidas, músculo evoluindo |
| accentSoft | `#E8EDFF` | fundos de destaque |
| stage / stage2 | `#0E1424` / `#1A2236` | palco escuro: corpo, treino em andamento, destaques |
| stageText / stageMuted | `#F2F4FA` / `#A9B2CC` | texto no palco |
| warn | `#F2A93B` | abaixo do ideal (nunca vermelho: não é erro) |
| good | `#12B76A` | recordes |

Cores do corpo no palco: sem treino `#26304A`, abaixo do ideal `#F5B54A`, no ideal `#8FA6FF`, evoluindo `#5B7CFF`.

## Regras

- **Palco escuro** para o que é imersivo: o corpo, o treino em andamento (modo foco), o topo do início, do resumo e do perfil. O resto é claro.
- **Um acento por tela.** Números grandes (800, `tabular-nums`, letter-spacing negativo).
- Cartões com raio 20 e borda de 1 px, sem sombra. Botões principais de 54 px.
- Cada número vem com uma legenda que diz o que ele é ("de academia", "levantados").
- Tipografia Inter: título 28/800, cabeçalho 16-17/700, corpo 15, legenda 12-13.
- Relógio: fundo preto puro; botão principal `#2F5BFF`; destaque de texto `#6E8BFF`.
