// GERADO a partir da TACO 4ª edição (NEPA/UNICAMP, 2011), valores por 100 g.
// Fonte dos dados: planilha original da TACO distribuída em github.com/raulfdm/taco-api.
// Campos vazios na TACO (não analisados ou traço) viraram 0.
// O app calcula calorias e macros com estes valores; a IA só escolhe alimentos e gramas.

export interface Food {
  tacoId: number;
  nome: string;
  kcal: number;
  proteinaG: number;
  carboG: number;
  gorduraG: number;
  fibraG: number;
}

export const FOODS: Food[] = [
  {
    "tacoId": 3,
    "nome": "Arroz, tipo 1, cozido",
    "kcal": 128.0,
    "proteinaG": 2.5,
    "carboG": 28.1,
    "gorduraG": 0.2,
    "fibraG": 1.6
  },
  {
    "tacoId": 1,
    "nome": "Arroz, integral, cozido",
    "kcal": 124.0,
    "proteinaG": 2.6,
    "carboG": 25.8,
    "gorduraG": 1.0,
    "fibraG": 2.7
  },
  {
    "tacoId": 561,
    "nome": "Feijão, carioca, cozido",
    "kcal": 76.0,
    "proteinaG": 4.8,
    "carboG": 13.6,
    "gorduraG": 0.5,
    "fibraG": 8.5
  },
  {
    "tacoId": 567,
    "nome": "Feijão, preto, cozido",
    "kcal": 77.0,
    "proteinaG": 4.5,
    "carboG": 14.0,
    "gorduraG": 0.5,
    "fibraG": 8.4
  },
  {
    "tacoId": 52,
    "nome": "Pão, trigo, forma, integral",
    "kcal": 253.0,
    "proteinaG": 9.4,
    "carboG": 49.9,
    "gorduraG": 3.7,
    "fibraG": 6.9
  },
  {
    "tacoId": 53,
    "nome": "Pão, trigo, francês",
    "kcal": 300.0,
    "proteinaG": 8.0,
    "carboG": 58.6,
    "gorduraG": 3.1,
    "fibraG": 2.3
  },
  {
    "tacoId": 88,
    "nome": "Batata, doce, cozida",
    "kcal": 77.0,
    "proteinaG": 0.6,
    "carboG": 18.4,
    "gorduraG": 0.1,
    "fibraG": 2.2
  },
  {
    "tacoId": 91,
    "nome": "Batata, inglesa, cozida",
    "kcal": 52.0,
    "proteinaG": 1.2,
    "carboG": 11.9,
    "gorduraG": 0.0,
    "fibraG": 1.3
  },
  {
    "tacoId": 129,
    "nome": "Mandioca, cozida",
    "kcal": 125.0,
    "proteinaG": 0.6,
    "carboG": 30.1,
    "gorduraG": 0.3,
    "fibraG": 1.6
  },
  {
    "tacoId": 7,
    "nome": "Aveia, flocos, crua",
    "kcal": 394.0,
    "proteinaG": 13.9,
    "carboG": 66.6,
    "gorduraG": 8.5,
    "fibraG": 9.1
  },
  {
    "tacoId": 533,
    "nome": "Cuscuz, de milho, cozido com sal",
    "kcal": 113.0,
    "proteinaG": 2.2,
    "carboG": 25.3,
    "gorduraG": 0.7,
    "fibraG": 2.1
  },
  {
    "tacoId": 410,
    "nome": "Frango, peito, sem pele, grelhado",
    "kcal": 159.0,
    "proteinaG": 32.0,
    "carboG": 0.0,
    "gorduraG": 2.5,
    "fibraG": 0.0
  },
  {
    "tacoId": 377,
    "nome": "Carne, bovina, patinho, sem gordura, grelhado",
    "kcal": 219.0,
    "proteinaG": 35.9,
    "carboG": 0.0,
    "gorduraG": 7.3,
    "fibraG": 0.0
  },
  {
    "tacoId": 326,
    "nome": "Carne, bovina, acém, moído, cozido",
    "kcal": 212.0,
    "proteinaG": 26.7,
    "carboG": 0.0,
    "gorduraG": 10.9,
    "fibraG": 0.0
  },
  {
    "tacoId": 346,
    "nome": "Carne, bovina, contra-filé, sem gordura, grelhado",
    "kcal": 194.0,
    "proteinaG": 35.9,
    "carboG": 0.0,
    "gorduraG": 4.5,
    "fibraG": 0.0
  },
  {
    "tacoId": 432,
    "nome": "Porco, lombo, assado",
    "kcal": 210.0,
    "proteinaG": 35.7,
    "carboG": 0.0,
    "gorduraG": 6.4,
    "fibraG": 0.0
  },
  {
    "tacoId": 488,
    "nome": "Ovo, de galinha, inteiro, cozido/10minutos",
    "kcal": 146.0,
    "proteinaG": 13.3,
    "carboG": 0.6,
    "gorduraG": 9.5,
    "fibraG": 0.0
  },
  {
    "tacoId": 486,
    "nome": "Ovo, de galinha, clara, cozida/10minutos",
    "kcal": 59.0,
    "proteinaG": 13.4,
    "carboG": 0.0,
    "gorduraG": 0.1,
    "fibraG": 0.0
  },
  {
    "tacoId": 277,
    "nome": "Atum, conserva em óleo",
    "kcal": 166.0,
    "proteinaG": 26.2,
    "carboG": 0.0,
    "gorduraG": 6.0,
    "fibraG": 0.0
  },
  {
    "tacoId": 319,
    "nome": "Sardinha, conserva em óleo",
    "kcal": 285.0,
    "proteinaG": 15.9,
    "carboG": 0.0,
    "gorduraG": 24.0,
    "fibraG": 0.0
  },
  {
    "tacoId": 449,
    "nome": "Iogurte, natural, desnatado",
    "kcal": 41.0,
    "proteinaG": 3.8,
    "carboG": 5.8,
    "gorduraG": 0.3,
    "fibraG": 0.0
  },
  {
    "tacoId": 448,
    "nome": "Iogurte, natural",
    "kcal": 51.0,
    "proteinaG": 4.1,
    "carboG": 1.9,
    "gorduraG": 3.0,
    "fibraG": 0.0
  },
  {
    "tacoId": 461,
    "nome": "Queijo, minas, frescal",
    "kcal": 264.0,
    "proteinaG": 17.4,
    "carboG": 3.2,
    "gorduraG": 20.2,
    "fibraG": 0.0
  },
  {
    "tacoId": 468,
    "nome": "Queijo, requeijão, cremoso",
    "kcal": 257.0,
    "proteinaG": 9.6,
    "carboG": 2.4,
    "gorduraG": 23.4,
    "fibraG": 0.0
  },
  {
    "tacoId": 182,
    "nome": "Banana, prata, crua",
    "kcal": 98.0,
    "proteinaG": 1.3,
    "carboG": 26.0,
    "gorduraG": 0.1,
    "fibraG": 2.0
  },
  {
    "tacoId": 179,
    "nome": "Banana, nanica, crua",
    "kcal": 92.0,
    "proteinaG": 1.4,
    "carboG": 23.8,
    "gorduraG": 0.1,
    "fibraG": 1.9
  },
  {
    "tacoId": 222,
    "nome": "Maçã, Fuji, com casca, crua",
    "kcal": 56.0,
    "proteinaG": 0.3,
    "carboG": 15.2,
    "gorduraG": 0.0,
    "fibraG": 1.3
  },
  {
    "tacoId": 226,
    "nome": "Mamão, Papaia, cru",
    "kcal": 40.0,
    "proteinaG": 0.5,
    "carboG": 10.4,
    "gorduraG": 0.1,
    "fibraG": 1.0
  },
  {
    "tacoId": 214,
    "nome": "Laranja, pêra, crua",
    "kcal": 37.0,
    "proteinaG": 1.0,
    "carboG": 8.9,
    "gorduraG": 0.1,
    "fibraG": 0.8
  },
  {
    "tacoId": 163,
    "nome": "Abacate, cru",
    "kcal": 96.0,
    "proteinaG": 1.2,
    "carboG": 6.0,
    "gorduraG": 8.4,
    "fibraG": 6.3
  },
  {
    "tacoId": 239,
    "nome": "Morango, cru",
    "kcal": 30.0,
    "proteinaG": 0.9,
    "carboG": 6.8,
    "gorduraG": 0.3,
    "fibraG": 1.7
  },
  {
    "tacoId": 100,
    "nome": "Brócolis, cozido",
    "kcal": 25.0,
    "proteinaG": 2.1,
    "carboG": 4.4,
    "gorduraG": 0.5,
    "fibraG": 3.4
  },
  {
    "tacoId": 78,
    "nome": "Alface, crespa, crua",
    "kcal": 11.0,
    "proteinaG": 1.3,
    "carboG": 1.7,
    "gorduraG": 0.2,
    "fibraG": 1.8
  },
  {
    "tacoId": 157,
    "nome": "Tomate, com semente, cru",
    "kcal": 15.0,
    "proteinaG": 1.1,
    "carboG": 3.1,
    "gorduraG": 0.2,
    "fibraG": 1.2
  },
  {
    "tacoId": 109,
    "nome": "Cenoura, cozida",
    "kcal": 30.0,
    "proteinaG": 0.8,
    "carboG": 6.7,
    "gorduraG": 0.2,
    "fibraG": 2.6
  },
  {
    "tacoId": 70,
    "nome": "Abobrinha, italiana, cozida",
    "kcal": 15.0,
    "proteinaG": 1.1,
    "carboG": 3.0,
    "gorduraG": 0.2,
    "fibraG": 1.6
  },
  {
    "tacoId": 142,
    "nome": "Pepino, cru",
    "kcal": 10.0,
    "proteinaG": 0.9,
    "carboG": 2.0,
    "gorduraG": 0.0,
    "fibraG": 1.1
  },
  {
    "tacoId": 260,
    "nome": "Azeite, de oliva, extra virgem",
    "kcal": 884.0,
    "proteinaG": 0.0,
    "carboG": 0.0,
    "gorduraG": 100.0,
    "fibraG": 0.0
  },
  {
    "tacoId": 557,
    "nome": "Amendoim, grão, cru",
    "kcal": 544.0,
    "proteinaG": 27.2,
    "carboG": 20.3,
    "gorduraG": 43.9,
    "fibraG": 8.0
  },
  {
    "tacoId": 589,
    "nome": "Castanha-do-Brasil, crua",
    "kcal": 643.0,
    "proteinaG": 14.5,
    "carboG": 15.1,
    "gorduraG": 63.5,
    "fibraG": 7.9
  },
  {
    "tacoId": 261,
    "nome": "Manteiga, com sal",
    "kcal": 726.0,
    "proteinaG": 0.4,
    "carboG": 0.1,
    "gorduraG": 82.4,
    "fibraG": 0.0
  },
  {
    "tacoId": 507,
    "nome": "Mel, de abelha",
    "kcal": 309.0,
    "proteinaG": 0.0,
    "carboG": 84.0,
    "gorduraG": 0.0,
    "fibraG": 0.0
  }
];

export function findFood(tacoId: number) {
  return FOODS.find((f) => f.tacoId === tacoId);
}
