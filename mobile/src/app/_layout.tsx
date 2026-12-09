import { Stack, useRouter, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button, Loading, T } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { DEMO } from '@/lib/demo';
import { isFirebaseConfigured } from '@/lib/firebase';
import { c, space, theme } from '@/theme/tokens';

/** Largura máxima do app em telas grandes (pontos). */
const LARGURA_MAX = 600;

// Decide para onde o usuário vai: sem login → /login, sem perfil →
// /onboarding, com tudo pronto → abas do app.
function Gate() {
  const { user, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const first = segments[0];
    if (!user) {
      if (first !== 'login') router.replace('/login');
    } else if (!profile?.onboardingCompleto) {
      if (first !== 'onboarding') router.replace('/onboarding');
    } else if (first === 'login' || first === 'onboarding') {
      router.replace('/');
    }
  }, [user, profile, loading, segments, router]);

  if (loading) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: c.bg },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="treino/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="treinar/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      <Stack.Screen name="relogio" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="conta" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="ajustes" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="montar" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

function MissingConfig() {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl, gap: space.md }}>
      <T variant="title">Configure o Firebase</T>
      <T muted>
        Copie o arquivo .env.example para .env, preencha com os dados do seu projeto Firebase e reinicie com
        npx expo start -c.
      </T>
    </View>
  );
}

/**
 * Se alguma tela quebrar, aparece isto em vez da tela branca. Os dados
 * gravados não se perdem (ficam no Firestore e na cópia offline); o treino em
 * andamento volta pela retomada.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error(error);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl, gap: space.md }}>
      <T variant="title">Algo deu errado nesta tela</T>
      <T muted>Seus dados estão salvos. Tente de novo; se continuar, feche e abra o app.</T>
      <Button title="Tentar de novo" onPress={() => retry()} />
      <Button
        variant="secondary"
        title="Voltar ao início"
        onPress={() => {
          if (typeof window !== 'undefined' && window.location) window.location.assign('/');
          else retry();
        }}
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      {/* iPad, computador ou celular deitado: o app fica numa coluna no centro
          em vez de esticar a tela toda (botões e textos longe demais). */}
      <View style={{ flex: 1, backgroundColor: c.surfaceAlt }}>
        <View style={{ flex: 1, width: '100%', maxWidth: LARGURA_MAX, alignSelf: 'center', backgroundColor: c.bg }}>
          {isFirebaseConfigured || DEMO ? (
            <AuthProvider>
              <Gate />
            </AuthProvider>
          ) : (
            <MissingConfig />
          )}
        </View>
      </View>
    </SafeAreaProvider>
  );
}
