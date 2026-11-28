// Paleta do relógio (tema "Aço"). Acento igual ao do app (mobile/src/theme/tokens.ts),
// com um azul mais claro para texto, que lê melhor sobre o preto.
// Zepp OS usa cores em hexadecimal numérico (0xRRGGBB).

export const COLOR = {
  bg: 0x000000, // AMOLED: preto puro economiza bateria
  surface: 0x1a1b1e,
  surfaceAlt: 0x26272b,
  border: 0x2e2f33,
  text: 0xf5f5f3,
  muted: 0x9a9b9f,
  faint: 0x5e5f63,
  accent: 0x6e8bff, // texto e números de destaque
  accentFill: 0x2f5bff, // fundo do botão principal
  accentPress: 0x2448cc,
  onAccent: 0xffffff,
  good: 0x13a35b,
}

// Bip 6: tela quadrada de 390 x 450 (designWidth 390 no app.json).
export const SCREEN = { w: 390, h: 450 }
export const PAD = 20
