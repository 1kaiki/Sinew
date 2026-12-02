import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/lib/alert';

import { BackHeader, Button, Card, Input, Row, Screen, Segmented, Stepper, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { saveProfile } from '@/lib/db';
import { formatDuration } from '@/lib/format';
import type { Goal, Level } from '@/lib/types';
import { space } from '@/theme/tokens';

// Ajustes do perfil: dados do treino e descanso padrão dos exercícios novos.
// O descanso da série válida não desce de 75 s: o padrão fica acima de 60 s
// (singer2024-descanso).
const MIN_DESCANSO_VALIDA = 75;
// Séries padrão (1 aquecimento, 3 válidas, 10 reps) só preenchem o exercício novo. REGRA DO APP.

export default function Ajustes() {
  const { user, profile } = useAuth();
  const [nome, setNome] = useState('');
  const [altura, setAltura] = useState('');
  const [nivel, setNivel] = useState<Level>();
  const [objetivo, setObjetivo] = useState<Goal>();
  const [dias, setDias] = useState('5');
  const [prep, setPrep] = useState(60);
  const [valida, setValida] = useState(120);
  const [sPrep, setSPrep] = useState(1);
  const [sValidas, setSValidas] = useState(3);
  const [reps, setReps] = useState(10);

  useEffect(() => {
    if (!profile) return;
    setNome(profile.nome);
    setAltura(String(profile.alturaCm));
    setNivel(profile.nivel);
    setObjetivo(profile.objetivo);
    setDias(String(profile.diasPorSemana));
    setPrep(profile.descansoPrepSeg ?? 60);
    setValida(profile.descansoValidaSeg ?? 120);
    setSPrep(profile.seriesPrepPadrao ?? 1);
    setSValidas(profile.seriesValidasPadrao ?? 3);
    setReps(profile.repsPadrao ?? 10);
  }, [profile]);

  const alturaOk = Number(altura) >= 120 && Number(altura) <= 230;
  const ok = nome.trim().length > 1 && alturaOk && !!nivel && !!objetivo;

  function salvar() {
    if (!user || !profile || !ok) return;
    saveProfile(user.uid, {
      ...profile,
      nome: nome.trim(),
      alturaCm: Number(altura),
      nivel: nivel!,
      objetivo: objetivo!,
      diasPorSemana: Number(dias),
      descansoPrepSeg: prep,
      descansoValidaSeg: valida,
      seriesPrepPadrao: sPrep,
      seriesValidasPadrao: sValidas,
      repsPadrao: reps,
    }).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
    Alert.alert('Salvo', 'Seus ajustes foram atualizados.');
  }

  return (
    <Screen footer={<Button title="Salvar ajustes" onPress={salvar} disabled={!ok} />}>
      <BackHeader title="Ajustes" />
      <Input label="Nome" value={nome} onChangeText={setNome} maxLength={40} />
      <Input label="Altura (cm)" value={altura} onChangeText={setAltura} keyboardType="number-pad" />
      <Segmented label="Nível" value={nivel} onChange={setNivel} options={[{ value: 'iniciante', label: 'Iniciante' }, { value: 'intermediario', label: 'Intermediário' }, { value: 'avancado', label: 'Avançado' }]} />
      <Segmented label="Objetivo principal" value={objetivo} onChange={setObjetivo} options={[{ value: 'hipertrofia', label: 'Hipertrofia' }, { value: 'forca', label: 'Força' }, { value: 'emagrecimento', label: 'Emagrecer' }, { value: 'condicionamento', label: 'Condicionamento' }]} />
      <Segmented label="Treinos por semana" value={dias} onChange={setDias} options={['2', '3', '4', '5', '6'].map((d) => ({ value: d, label: d }))} />

      <Card style={{ gap: space.md }}>
        <T variant="heading">Séries padrão dos exercícios novos</T>
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="field" muted>Aquecimento</T>
            <Stepper value={String(sPrep)} onMinus={() => setSPrep(Math.max(0, sPrep - 1))} onPlus={() => setSPrep(Math.min(5, sPrep + 1))} />
          </View>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="field" muted>Válidas</T>
            <Stepper value={String(sValidas)} onMinus={() => setSValidas(Math.max(1, sValidas - 1))} onPlus={() => setSValidas(Math.min(8, sValidas + 1))} />
          </View>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="field" muted>Reps</T>
            <Stepper value={String(reps)} onMinus={() => setReps(Math.max(1, reps - 1))} onPlus={() => setReps(Math.min(30, reps + 1))} />
          </View>
        </Row>
        <T variant="small" muted>Para mudar todos os treinos de uma vez, use Montar meu treino na aba Treinos.</T>
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="heading">Descanso padrão dos exercícios novos</T>
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="field" muted>Aquecimento</T>
            <Stepper value={formatDuration(prep)} onMinus={() => setPrep(Math.max(15, prep - 15))} onPlus={() => setPrep(prep + 15)} />
          </View>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="field" muted>Série válida</T>
            <Stepper value={formatDuration(valida)} onMinus={() => setValida(Math.max(MIN_DESCANSO_VALIDA, valida - 15))} onPlus={() => setValida(valida + 15)} />
          </View>
        </Row>
        <T variant="small" muted>Descansar mais de 60 s entre séries válidas tende a render um pouco mais de hipertrofia (Singer et al., 2024).</T>
      </Card>
    </Screen>
  );
}
