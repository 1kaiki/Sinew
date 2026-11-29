import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Loading, T } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { DEMO } from '@/lib/demo';
import { isFirebaseConfigured } from '@/lib/firebase';
import { c, space, theme } from '@/theme/tokens';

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
      <Stack.Screen name="evidencias" options={{ animation: 'slide_from_right' }} />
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

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      {isFirebaseConfigured || DEMO ? (
        <AuthProvider>
          <Gate />
        </AuthProvider>
      ) : (
        <MissingConfig />
      )}
    </SafeAreaProvider>
  );
}
