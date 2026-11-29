import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, useSegments } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { c } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons name={name} color={color as string} size={26} />;
  };

export default function TabsLayout() {
  // A aba Corpo usa o palco escuro (telas 06 e 08), então a barra de baixo
  // fica escura também. A tela de foco de um músculo (07) é clara.
  const segments = useSegments() as string[];
  const dark = segments[1] === 'corpo' && segments[2] !== '[regiao]';

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: dark ? c.stageText : c.accent,
        tabBarInactiveTintColor: dark ? c.stageMuted : c.textMuted,
        tabBarStyle: { backgroundColor: dark ? c.stage : c.surface, borderTopColor: dark ? '#1E2740' : c.border, height: 86, paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="treinos" options={{ title: 'Treinos', tabBarIcon: icon('barbell-outline') }} />
      <Tabs.Screen name="corpo" options={{ title: 'Corpo', tabBarIcon: icon('accessibility-outline') }} />
      <Tabs.Screen name="coach" options={{ title: 'Coach', tabBarIcon: icon('sparkles-outline') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
