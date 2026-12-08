import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Tabs, useSegments, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { c, fonte } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons name={name} color={color as string} size={26} />;
  };

// Tela inicial de cada aba com pilha própria.
const RAIZ: Record<string, Href> = { treinos: '/treinos', corpo: '/corpo', perfil: '/perfil' };

export default function TabsLayout() {
  // A aba Corpo usa o palco escuro (telas 06 e 08), então a barra de baixo
  // fica escura também. A tela de foco de um músculo (07) é clara.
  const segments = useSegments() as string[];
  const dark = segments[1] === 'corpo' && segments[2] !== '[regiao]';
  // Cada aba da biblioteca ocupa 56: margem 5 + ícone 28 + 2 + nome 16 + margem 5.
  // Embaixo, a faixa da barrinha de início do iPhone (34) é maior que o
  // necessário: o nome pode ficar 12 mais perto dela sem encostar.
  const insets = useSafeAreaInsets();
  const ITEM = 56;
  const TOPO = 6;
  const baixo = insets.bottom > 0 ? insets.bottom - 12 : 6;
  const altura = TOPO + ITEM + baixo;

  return (
    <Tabs
      backBehavior="history"
      // Tocar de novo na aba que já está aberta (ou dois toques seguidos)
      // volta para a tela inicial dela.
      screenListeners={({ navigation, route }) => ({
        tabPress: (e) => {
          if (!navigation.isFocused()) return;
          const aninhada = navigation.getState()?.routes.find((r: { key: string }) => r.key === route.key)?.state;
          const raiz = RAIZ[route.name];
          if (!raiz || !aninhada || (aninhada.index ?? 0) === 0) return;
          e.preventDefault();
          router.dismissTo(raiz);
        },
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: dark ? c.stageText : c.accent,
        tabBarInactiveTintColor: dark ? c.stageMuted : c.textMuted,
        tabBarStyle: { backgroundColor: dark ? c.stage : c.surface, borderTopColor: dark ? '#1E2740' : c.border, height: altura, paddingTop: TOPO, paddingBottom: baixo },
        tabBarLabelStyle: { ...fonte, fontSize: 12, fontWeight: '600', marginTop: 2 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="treinos" options={{ title: 'Treinos', tabBarIcon: icon('barbell-outline') }} />
      <Tabs.Screen name="corpo" options={{ title: 'Corpo', tabBarIcon: icon('accessibility-outline') }} />
      <Tabs.Screen name="dieta" options={{ title: 'Dieta', tabBarIcon: icon('nutrition-outline') }} />
      <Tabs.Screen
        name="coach"
        options={{
          title: 'Coach',
          // Apito de treinador (MaterialCommunityIcons, mesmo traço fino dos outros).
          tabBarIcon: ({ color }) => <MaterialCommunityIcons name="whistle-outline" color={color as string} size={27} />,
        }}
      />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
