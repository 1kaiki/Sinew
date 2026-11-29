import { Stack } from 'expo-router';

import { c } from '@/theme/tokens';

// Pilha dentro da aba: as telas de detalhe abrem por cima mantendo a barra
// de abas embaixo, como nos desenhos.
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.stage }, animation: 'slide_from_right' }} />;
}
