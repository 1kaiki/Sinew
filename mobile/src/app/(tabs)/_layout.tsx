import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { router, Tabs, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { c } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

// Tela inicial de cada aba com pilha própria.
const RAIZ: Record<string, Href> = { treinos: '/treinos', corpo: '/corpo', perfil: '/perfil' };

const ICONES: Record<string, { nome: string; icone: (cor: string) => ReactNode }> = {
  index: { nome: 'Início', icone: (cor) => <Ionicons name={'home-outline' as IconName} size={23} color={cor} /> },
  treinos: { nome: 'Treinos', icone: (cor) => <Ionicons name="barbell-outline" size={24} color={cor} /> },
  corpo: { nome: 'Corpo', icone: (cor) => <Ionicons name="accessibility-outline" size={23} color={cor} /> },
  dieta: { nome: 'Dieta', icone: (cor) => <Ionicons name="nutrition-outline" size={23} color={cor} /> },
  // Apito de treinador (mesmo traço fino dos outros).
  coach: { nome: 'Coach', icone: (cor) => <MaterialCommunityIcons name="whistle-outline" size={24} color={cor} /> },
  perfil: { nome: 'Perfil', icone: (cor) => <Ionicons name="person-outline" size={23} color={cor} /> },
};

/**
 * Barra de abas flutuante (pílula escura com a aba ativa num círculo azul),
 * como nas referências escolhidas. Só ícones, cada um com o nome para leitores
 * de tela. Tocar de novo na aba aberta volta para a tela inicial dela.
 */
function BarraFlutuante({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const baixo = insets.bottom > 0 ? insets.bottom - 6 : 14;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: baixo, alignItems: 'center' }}>
      <View
        style={{
          width: '100%',
          maxWidth: 560,
          paddingHorizontal: 16,
        }}
      >
        <View
          style={{
            height: 64,
            borderRadius: 32,
            backgroundColor: 'rgba(22,27,39,0.96)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.08)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-around',
            paddingHorizontal: 6,
            shadowColor: '#000',
            shadowOpacity: 0.4,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: 8 },
          }}
        >
          {state.routes.map((route, index) => {
            const info = ICONES[route.name];
            if (!info) return null;
            const ativo = state.index === index;
            const tocar = () => {
              Haptics.selectionAsync().catch(() => {});
              // O tabPress passa pelo screenListeners abaixo (volta à raiz da aba).
              const evento = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (evento.defaultPrevented || ativo) return;
              navigateToTab(route.key);
            };
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={info.nome}
                accessibilityState={{ selected: ativo }}
                onPress={tocar}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ativo ? c.accent : 'transparent',
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                {info.icone(ativo ? '#FFFFFF' : c.textMuted)}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <BarraFlutuante {...props} />}
      // Tocar de novo na aba que já está aberta volta para a tela inicial dela.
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
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="treinos" />
      <Tabs.Screen name="corpo" />
      <Tabs.Screen name="dieta" />
      <Tabs.Screen name="coach" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
