import { deleteField, doc, updateDoc } from 'firebase/firestore';

import { Alert } from './alert';
import { DEMO, demoStore } from './demo';
import { db } from './firebase';
import type { Profile } from './types';

// Antes da primeira pergunta ao coach ou do primeiro cardápio, a pessoa
// autoriza o envio dos dados para a IA (LGPD: dado de saúde indo para um
// serviço de fora). A data fica no perfil (iaAutorizadaEm) e o backend
// recusa a chamada sem ela (functions/src/limits.ts, exigirAutorizacaoIA).

export const TEXTO_AUTORIZACAO_IA =
  'O coach e o cardápio usam a IA da Anthropic. Para responder, ela recebe o que você escreve e um resumo dos seus dados no Sinew: perfil (idade, sexo, altura, peso), treinos, séries feitas, medidas e dieta. Ela não recebe seu nome nem seu e-mail, e a Anthropic não usa esses dados para treinar a IA. Você pode desligar quando quiser em Conta e privacidade.';

export async function salvarAutorizacaoIA(uid: string, autorizar: boolean) {
  if (DEMO) {
    const { iaAutorizadaEm: _a, ...resto } = demoStore.profile();
    return demoStore.setProfile(autorizar ? { ...resto, iaAutorizadaEm: Date.now() } : resto);
  }
  await updateDoc(doc(db, 'users', uid), { iaAutorizadaEm: autorizar ? Date.now() : deleteField() });
}

/** true se já autorizou ou se autorizou agora; false se recusou. */
export function garantirAutorizacaoIA(uid: string, profile: Profile | null | undefined): Promise<boolean> {
  if (profile?.iaAutorizadaEm) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert('Usar a IA?', TEXTO_AUTORIZACAO_IA, [
      { text: 'Agora não', style: 'cancel', onPress: () => resolve(false) },
      {
        text: 'Autorizar',
        onPress: () => {
          salvarAutorizacaoIA(uid, true)
            .then(() => resolve(true))
            .catch(() => resolve(false));
        },
      },
    ]);
  });
}
