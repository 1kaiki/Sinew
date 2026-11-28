import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Button, Card, Input, Row, Screen, T } from '@/components/ui';
import { EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { deleteRoutine, saveRoutine, useRoutines } from '@/lib/db';
import type { Exercise, Routine, RoutineExercise } from '@/lib/types';
import { c, radius, space, type } from '@/theme/tokens';

function slug(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function Stepper({ label, value, onChange, step = 1, suffix = '' }: { label: string; value: number; onChange: (v: number) => void; step?: number; suffix?: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T variant="label" faint>{label}</T>
      <Row style={{ gap: space.xs }}>
        <Pressable onPress={() => onChange(Math.max(0, +(value - step).toFixed(2)))} hitSlop={8}>
          <Ionicons name="remove-circle-outline" size={22} color={c.textMuted} />
        </Pressable>
        <T variant="heading" style={{ minWidth: 40, textAlign: 'center' }}>{`${String(value).replace('.', ',')}${suffix}`}</T>
        <Pressable onPress={() => onChange(+(value + step).toFixed(2))} hitSlop={8}>
          <Ionicons name="add-circle-outline" size={22} color={c.textMuted} />
        </Pressable>
      </Row>
    </View>
  );
}

function ExercisePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (e: Exercise) => void }) {
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => {
    const q = slug(busca);
    return EXERCISES.filter((e) => !q || slug(e.nome).includes(q) || e.grupo.includes(q));
  }, [busca]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg, padding: space.lg, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title">Exercícios</T>
          <Button variant="ghost" title="Fechar" onPress={onClose} />
        </Row>
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome ou músculo"
          placeholderTextColor={c.textFaint}
          style={[type.body, { color: c.text, backgroundColor: c.surface, borderRadius: radius.md, height: 44, paddingHorizontal: space.md }]}
        />
        <ScrollView contentContainerStyle={{ gap: space.xs }}>
          {lista.map((e) => (
            <Pressable key={e.id} onPress={() => onPick(e)} style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <T>{e.nome}</T>
              <T variant="small" muted>{MUSCLE_LABEL[e.grupo]}</T>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// Editor de um dia da divisão. "novo" cria um treino em branco.
export default function EditRoutine() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (routine || loading) return;
    const found = routines.find((r) => r.id === id);
    setRoutine(found ?? { id: '', nome: '', descricao: '', ordem: routines.length, exercicios: [] });
  }, [routines, loading, id, routine]);

  if (!routine) return <Screen><T muted>Carregando…</T></Screen>;

  const update = (i: number, patch: Partial<RoutineExercise>) =>
    setRoutine({ ...routine, exercicios: routine.exercicios.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const move = (i: number, d: number) => {
    const ex = [...routine.exercicios];
    const j = i + d;
    if (j < 0 || j >= ex.length) return;
    [ex[i], ex[j]] = [ex[j], ex[i]];
    setRoutine({ ...routine, exercicios: ex });
  };

  async function save() {
    if (!user || !routine) return;
    setSaving(true);
    const finalId = routine.id || slug(routine.nome) || `treino-${Date.now()}`;
    await saveRoutine(user.uid, { ...routine, id: finalId });
    setSaving(false);
    router.back();
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={c.text} />
        </Pressable>
        <Button title="Salvar" onPress={save} loading={saving} disabled={!routine.nome.trim()} style={{ height: 40 }} />
      </Row>

      <Input label="Nome" value={routine.nome} onChangeText={(nome) => setRoutine({ ...routine, nome })} placeholder="Ex.: Upper 1" />
      <Input label="Descrição" value={routine.descricao ?? ''} onChangeText={(descricao) => setRoutine({ ...routine, descricao })} placeholder="Ex.: Peito e costas" />

      {routine.exercicios.map((e, i) => (
        <Card key={`${e.exerciseId}-${i}`}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T variant="heading">{`${i + 1}. ${e.nome}`}</T>
              <T variant="small" muted>{MUSCLE_LABEL[e.grupo]}</T>
            </View>
            <Row style={{ gap: space.sm }}>
              <Ionicons name="arrow-up" size={20} color={c.textMuted} onPress={() => move(i, -1)} />
              <Ionicons name="arrow-down" size={20} color={c.textMuted} onPress={() => move(i, 1)} />
              <Ionicons
                name="trash-outline"
                size={20}
                color={c.bad}
                onPress={() => setRoutine({ ...routine, exercicios: routine.exercicios.filter((_, j) => j !== i) })}
              />
            </Row>
          </Row>
          <Row>
            <Stepper label="Preparação" value={e.seriesPrep} onChange={(v) => update(i, { seriesPrep: v })} />
            <Stepper label="Válidas" value={e.seriesValidas} onChange={(v) => update(i, { seriesValidas: v })} />
          </Row>
          <Row>
            <Stepper label="Carga" value={e.cargaAlvoKg} onChange={(v) => update(i, { cargaAlvoKg: v })} step={2.5} suffix=" kg" />
            <Stepper label="Reps" value={e.repsAlvo} onChange={(v) => update(i, { repsAlvo: v })} />
          </Row>
          <Row>
            <Stepper label="Desc. prep." value={e.descansoPrepSeg} onChange={(v) => update(i, { descansoPrepSeg: v })} step={15} suffix="s" />
            <Stepper label="Desc. válida" value={e.descansoValidaSeg} onChange={(v) => update(i, { descansoValidaSeg: v })} step={15} suffix="s" />
          </Row>
        </Card>
      ))}

      <Button variant="secondary" title="+ Adicionar exercício" onPress={() => setPicker(true)} />

      {routine.id ? (
        <Button
          variant="danger"
          title="Excluir treino"
          onPress={() =>
            Alert.alert('Excluir treino?', 'O histórico das sessões continua salvo.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Excluir',
                style: 'destructive',
                onPress: async () => {
                  if (user) await deleteRoutine(user.uid, routine.id);
                  router.back();
                },
              },
            ])
          }
        />
      ) : null}

      <ExercisePicker
        visible={picker}
        onClose={() => setPicker(false)}
        onPick={(ex) => {
          setPicker(false);
          setRoutine({
            ...routine,
            exercicios: [
              ...routine.exercicios,
              {
                exerciseId: ex.id,
                nome: ex.nome,
                grupo: ex.grupo,
                seriesPrep: 2,
                seriesValidas: 2,
                descansoPrepSeg: 60,
                descansoValidaSeg: 120,
                cargaAlvoKg: 0,
                repsAlvo: 10,
              },
            ],
          });
        }}
      />
    </Screen>
  );
}
