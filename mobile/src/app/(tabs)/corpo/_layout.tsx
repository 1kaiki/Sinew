import { Stack } from 'expo-router';

import { c } from '@/theme/tokens';

// A tela inicial da aba fica sempre embaixo da pilha, mesmo quando um
// detalhe abre direto (link de outra aba ou recarregar a página): assim o
// Voltar e os dois toques na aba sempre têm para onde ir.
export const unstable_settings = { initialRouteName: 'index' };

// Pilha dentro da aba: as telas de detalhe abrem por cima mantendo a barra
// de abas embaixo, como nos desenhos.
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.stage }, animation: 'slide_from_right' }} />;
}
