// Paleta do relógio (tema "Aço"). Acento igual ao do app (mobile/src/theme/tokens.ts),
// com um azul mais claro para texto, que lê melhor sobre o preto.
// Zepp OS usa cores em hexadecimal numérico (0xRRGGBB).

export const COLOR = {
  bg: 0x000000, // AMOLED: preto puro economiza bateria
  surface: 0x16171a,
  surfaceAlt: 0x222328,
  border: 0x2a2b30,
  text: 0xf5f5f3,
  muted: 0x8b8c91,
  faint: 0x7d7e83, // 5,1:1 sobre o preto (a Apple pede 4,5:1 para texto pequeno)
  accent: 0x7c95ff, // texto e números de destaque
  accentFill: 0x2f5bff, // fundo do botão principal
  accentPress: 0x2448cc,
  onAccent: 0xffffff,
  good: 0x2bd38a,
  warn: 0xffb547,
  bad: 0xff5a5f,
  badFill: 0x2a1416,
  ring: 0x1d1e22, // trilho do anel
  dotPrep: 0x6b6c71, // série de aquecimento feita
  dotTodo: 0x2a2b30, // série por fazer
}

/**
 * Faixa do topo no treino: a cor diz a fase de longe (texto preto em cima).
 * pronto e confirmar: azul-claro; em série: branca; descanso: laranja;
 * descanso cumprido e exercício concluído: verde; menu de sair: cinza.
 */
export const FAIXA = {
  pronto: { cor: 0xc9d3ff, texto: 'PRONTO' },
  confirmar: { cor: 0xc9d3ff, texto: 'CONFIRMAR' },
  serie: { cor: 0xffffff, texto: 'EM SÉRIE' },
  descanso: { cor: 0xffb547, texto: 'DESCANSO' },
  podeIr: { cor: 0x2bd38a, texto: 'PODE IR' },
  concluido: { cor: 0x2bd38a, texto: 'CONCLUÍDO' },
  sair: { cor: 0x9a9b9f, texto: 'SAIR' },
}

// Bip 6: tela quadrada de 390 x 450 (designWidth 390 no app.json).
export const SCREEN = { w: 390, h: 450 }
export const PAD = 20
/** Altura da faixa do topo no treino. */
export const FAIXA_H = 84
