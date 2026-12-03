import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Fontes } from '@/components/Fontes';
import { Row, T } from '@/components/ui';
import { EXERCISES } from '@/data/exercises';
import { Alert } from '@/lib/alert';
import { sugestoesDoTreino, type Sugestao } from '@/lib/body';
import { saveRoutine } from '@/lib/db';
import { exercicioNovo } from '@/lib/routines';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import type { Exercise, Profile, Routine } from '@/lib/types';
import { c, radius, space } from '@/theme/tokens';

// "Melhore seu treino": músculos fora da faixa de 10 a 20 séries válidas por
// semana no treino salvo, com exercícios da biblioteca para completar. Sem IA:
// regra de body.ts (sugestoesDoTreino), com as fontes. Nada muda sem o toque
// do usuário em "Adicionar".

const num = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');

function texto(s: Sugestao) {
  if (s.tipo === 'falta') return 'Nenhuma série no seu treino, nem como músculo secundário.';
  if (s.tipo === 'abaixo') return `${num(s.seriesPorSemana)} ${s.seriesPorSemana === 1 ? 'série válida' : 'séries válidas'} por semana no plano. O ideal é de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}.`;
  return `${num(s.seriesPorSemana)} séries por semana. Acima de ${WEEKLY_SETS_REF.max}, o ganho extra tende a ser menor: dá pra tirar séries e economizar tempo.`;
}

const ROTULO = { falta: 'Fora do treino', abaixo: 'Abaixo do ideal', acima: 'Acima de 20' } as const;
const COR = { falta: '#D92D20', abaixo: '#B7791F', acima: '#2F5BFF' } as const;
const FUNDO = { falta: '#FDECEA', abaixo: '#FFF4DF', acima: '#E8EDFF' } as const;

function Item({ s, uid, profile, routines }: { s: Sugestao; uid?: string; profile?: Profile | null; routines: Routine[] }) {
  const [verFontes, setVerFontes] = useState(false);

  function adicionar(ex: Exercise) {
    const treino = s.treino;
    if (!uid || !treino) return;
    const novo = exercicioNovo(ex, profile, routines, treino.id);
    Alert.alert(
      `Adicionar ao ${treino.nome}?`,
      `${ex.nome} entra no fim do ${treino.nome} com ${novo.seriesPrep} de aquecimento e ${novo.seriesValidas} válidas. Dá pra ajustar no editor.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Adicionar',
          onPress: () => {
            saveRoutine(uid, { ...treino, exercicios: [...treino.exercicios, novo] }).catch((e) =>
              Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)),
            );
          },
        },
      ],
    );
  }

  return (
    <View style={{ gap: space.sm, paddingVertical: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading" style={{ flex: 1 }}>{s.region.nome}</T>
        <View style={{ backgroundColor: FUNDO[s.tipo], borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
          <T variant="small" style={{ color: COR[s.tipo], fontWeight: '700' }}>{ROTULO[s.tipo]}</T>
        </View>
      </Row>
      <T muted>{texto(s)}</T>

      {s.exercicios.length && s.treino ? (
        <View style={{ gap: space.xs }}>
          <T variant="small" muted>{`Toque pra adicionar ao ${s.treino.nome}:`}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {s.exercicios.map((ex) => (
              <Pressable
                key={ex.id}
                accessibilityRole="button"
                accessibilityLabel={`Adicionar ${ex.nome} ao ${s.treino?.nome}`}
                onPress={() => adicionar(ex)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: c.accentSoft,
                  borderRadius: radius.pill,
                  paddingLeft: space.sm,
                  paddingRight: space.md,
                  height: 34,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Ionicons name="add" size={18} color={c.accent} />
                <T variant="small" style={{ color: c.accent, fontWeight: '600' }}>{ex.nome}</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <Row style={{ gap: space.lg }}>
        <Pressable accessibilityRole="link" onPress={() => router.push(`/corpo/${s.region.id}`)}>
          <T variant="small" accent style={{ fontWeight: '600' }}>Ver no corpo</T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setVerFontes(!verFontes)}>
          <T variant="small" muted style={{ fontWeight: '600' }}>{verFontes ? 'Esconder fontes' : 'Por quê? Ver fontes'}</T>
        </Pressable>
      </Row>
      {verFontes ? <Fontes ids={s.fontes} /> : null}
    </View>
  );
}

export function MelhoreTreino({ uid, profile, routines, max = 3 }: { uid?: string; profile?: Profile | null; routines: Routine[]; max?: number }) {
  const [todos, setTodos] = useState(false);
  const dias = profile?.diasPorSemana || routines.length;
  const sugestoes = useMemo(() => sugestoesDoTreino(routines, dias, EXERCISES), [routines, dias]);
  if (!routines.length || !sugestoes.length) return null;
  const lista = todos ? sugestoes : sugestoes.slice(0, max);

  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, padding: space.lg, paddingBottom: space.sm }}>
      <Row style={{ gap: space.md }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="construct-outline" size={20} color={c.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="heading" style={{ fontSize: 18 }}>Melhore seu treino</T>
          <T variant="small" muted>{`${sugestoes.length} ${sugestoes.length === 1 ? 'ponto' : 'pontos'} pelo treino que você salvou`}</T>
        </View>
      </Row>
      {lista.map((s, k) => (
        <View key={s.region.id} style={{ borderTopWidth: k === 0 ? 0 : 1, borderTopColor: c.border }}>
          <Item s={s} uid={uid} profile={profile} routines={routines} />
        </View>
      ))}
      {sugestoes.length > max ? (
        <Pressable accessibilityRole="button" onPress={() => setTodos(!todos)} style={{ alignItems: 'center', paddingVertical: space.md, borderTopWidth: 1, borderTopColor: c.border }}>
          <T variant="heading" accent style={{ fontSize: 15 }}>{todos ? 'Mostrar menos' : `Ver todos (${sugestoes.length})`}</T>
        </Pressable>
      ) : null}
    </View>
  );
}
