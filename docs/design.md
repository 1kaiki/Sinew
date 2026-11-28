# Forja: design

O design completo de cada tela está em `docs/telas/` (01 a 17 celular, 18 a 22 relógio). O código deve seguir essas imagens.

Minimalista, alto contraste, números grandes e um acento só. Tudo que importa entre séries precisa ser lido em um segundo.

## Direções visuais

Trocar a direção é uma linha: `ACTIVE_THEME` em `mobile/src/theme/tokens.ts`, e a paleta do relógio em `watch/utils/theme.js`.

| Direção | Fundo | Superfície | Texto | Acento | Ideia |
| --- | --- | --- | --- | --- | --- |
| A · Brasa | `#0E0F11` | `#17181B` | `#F4F3F0` | `#FF5A1F` | Metal em brasa. Combina com o nome. |
| B · Aço (escolhida) | `#F5F5F3` | `#FFFFFF` | `#121314` | `#2F5BFF` | Claro, quase monocromático, frio. |
| C · Ferro | `#0B0D0C` | `#151816` | `#EEF2EF` | `#B8F23A` | Escuro e esportivo. |

O relógio é sempre fundo preto puro (AMOLED gasta menos bateria). No Aço, o botão principal usa `#2F5BFF` e textos de destaque usam `#6E8BFF`, que lê melhor sobre o preto.

## Regras

- **Um acento por tela.** Ele marca a ação principal, a série válida e o descanso. O resto é neutro.
- **Números primeiro.** Tempo, carga e reps em tamanho grande e `tabular-nums`, pra não pularem quando mudam.
- **Rótulos em caixa alta pequena** (11 px, espaçamento 0,8) só para categorias: "TREINO DE HOJE", "VÁLIDA".
- **Cartões** com raio de 16, borda de 1 px e sem sombra.
- **Botão principal** com 52 px de altura no celular e 84 px no relógio, ocupando a largura toda: dá pra acertar suado e com pressa.
- **Cores de estado:** forte = verde, fraco = âmbar, sem dados = apagado. Nunca vermelho para "fraco" (não é erro).

## Tipografia (celular)

| Uso | Tamanho | Peso |
| --- | --- | --- |
| Display (treino do dia, metas) | 40 | 700 |
| Título | 24 | 700 |
| Cabeçalho | 17 | 600 |
| Corpo | 15 | 400 |
| Pequeno | 13 | 400 |
| Rótulo | 11 | 600, caixa alta |

## Espaçamento

4 · 8 · 12 · 16 · 24 · 32. Padding de tela de 16 e gap entre cartões de 16.

## Relógio (390 x 450)

```
┌──────────────────────────────┐
│ ✕ PC                  32:14  │  topo: sair, treino, tempo total
│ Crucifixo máquina            │  nome do exercício (30)
│ Ex. 1/4 · Série 4/5 · VÁLIDA │  info (acento se válida)
│                              │
│            1:24              │  número grande (72): meta, série ou descanso
│   descanso · próxima: 70×8   │
│ ♥ 128          [+30 s]       │  FC · ações secundárias
│ ┌──────────────────────────┐ │
│ │      INICIAR SÉRIE       │ │  botão principal (também no botão físico)
│ └──────────────────────────┘ │
└──────────────────────────────┘
```
