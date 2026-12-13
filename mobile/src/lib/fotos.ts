import { Platform } from 'react-native';

import { COM_FOTO } from '@/data/fotos';

// Fotos dos exercícios (free-exercise-db, domínio público, em tom azul-aço),
// geradas por scripts/gerar-fotos.py em public/exercicios. Ficam no Firebase
// Hosting, fora do pacote do app: o navegador baixa só as que aparecem e
// guarda por 30 dias (Cache-Control em firebase.json).

const HOSPEDAGEM = 'https://sinew-e911f.web.app';

/** Endereço da foto do exercício, ou undefined se ele não tem foto igual. */
export function fotoDoExercicio(exerciseId: string | undefined): string | undefined {
  if (!exerciseId || !COM_FOTO.has(exerciseId)) return undefined;
  const caminho = `/exercicios/${exerciseId}.jpg`;
  return Platform.OS === 'web' ? caminho : HOSPEDAGEM + caminho;
}

/** Foto de um treino: a do primeiro exercício que tem foto. */
export function fotoDoTreino(exercicios: { exerciseId: string }[]): string | undefined {
  for (const e of exercicios) {
    const f = fotoDoExercicio(e.exerciseId);
    if (f) return f;
  }
  return undefined;
}
