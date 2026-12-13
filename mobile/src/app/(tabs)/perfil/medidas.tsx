import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/lib/alert';

import { LineChart } from '@/components/LineChart';
import { BackHeader, Button, Card, Divider, Input, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { addBodyMetric, deleteBodyMetric, saveProfile, useBodyMetrics, useDietPlan } from '@/lib/db';
import { formatKg } from '@/lib/format';
import { c, space } from '@/theme/tokens';

// Peso e medidas (docs/telas/11-Medidas.png).

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dia = (ts: number) => `${new Date(ts).getDate()} ${MESES[new Date(ts).getMonth()]}`;
const num = (s: string) => Number(s.replace(',', '.'));
const kg = (n: number) => n.toFixed(1).replace('.', ',').replace(',0', '');

export default function Medidas() {
  const { user, profile } = useAuth();
  const { items } = useBodyMetrics(user?.uid);
  const dieta = useDietPlan(user?.uid);
  const [peso, setPeso] = useState('');
  const [cintura, setCintura] = useState('');
  const [braco, setBraco] = useState('');

  const pesoOk = num(peso) >= 30 && num(peso) <= 300;
  const cinturaOk = !cintura || (num(cintura) >= 40 && num(cintura) <= 200);
  const bracoOk = !braco || (num(braco) >= 15 && num(braco) <= 80);

  function salvar() {
    if (!user || !pesoOk || !cinturaOk || !bracoOk) return;
    addBodyMetric(user.uid, {
      data: Date.now(),
      pesoKg: num(peso),
      ...(cintura ? { cinturaCm: num(cintura) } : {}),
      ...(braco ? { bracoCm: num(braco) } : {}),
    }).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
    // O peso mais recente também atualiza o perfil, que a dieta e a IA usam.
    if (profile) saveProfile(user.uid, { ...profile, pesoKg: num(peso) }).catch(() => {});
    setPeso('');
    setCintura('');
    setBraco('');
  }

  const cronologico = [...items].reverse();
  const atual = items[0];
  const primeiro = cronologico[0];
  const delta = atual && primeiro && atual !== primeiro ? atual.pesoKg - primeiro.pesoKg : null;
  const semanas = atual && primeiro ? Math.max(1, Math.round((atual.data - primeiro.data) / (7 * 86400000))) : 0;
  const meta = dieta?.pesoMetaKg;
  const indo = delta !== null && meta !== undefined && Math.sign(delta) === Math.sign(meta - primeiro.pesoKg);

  return (
    <Screen abas>
      <BackHeader title="Peso e medidas" para="/perfil" />

      <Stage style={{ padding: space.xl }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            <T tone="stageMuted">Peso atual</T>
            <T variant="hero" tone="stage" style={{ fontSize: 56 }}>{atual ? `${kg(atual.pesoKg)} kg` : '—'}</T>
          </View>
          {delta !== null ? (
            <View style={{ alignItems: 'flex-end', marginTop: space.xl }}>
              <T variant="heading" style={{ color: indo ? '#6EE7A8' : c.stageText }}>{`${delta > 0 ? '+' : '−'}${kg(Math.abs(delta))} kg`}</T>
              <T tone="stageMuted">{`em ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}`}</T>
            </View>
          ) : null}
        </Row>
        {cronologico.length > 1 ? (
          <>
            <LineChart dark values={cronologico.map((m) => m.pesoKg)} baseline={meta} height={110} />
            <Row style={{ justifyContent: 'space-between' }}>
              <T tone="stageMuted">{dia(primeiro.data)}</T>
              {meta ? <T tone="stageMuted">{`Meta da dieta: ${kg(meta)} kg`}</T> : null}
              <T tone="stageMuted">hoje</T>
            </Row>
          </>
        ) : (
          <T tone="stageMuted">Registre o peso algumas vezes por semana para ver a curva.</T>
        )}
      </Stage>

      <Card style={{ gap: space.md }}>
        <T variant="heading" style={{ fontSize: 20 }}>Registrar hoje</T>
        <Input label="Peso (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder={atual ? kg(atual.pesoKg) : '75'} />
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Input label="Cintura (cm)" value={cintura} onChangeText={setCintura} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Input label="Braço (cm)" value={braco} onChangeText={setBraco} keyboardType="decimal-pad" /></View>
        </Row>
        {peso && !pesoOk ? <T variant="small" tone="bad">Peso entre 30 e 300 kg.</T> : null}
        {!cinturaOk || !bracoOk ? <T variant="small" tone="bad">Confira as medidas em centímetros.</T> : null}
        <Button title="Registrar" onPress={salvar} disabled={!pesoOk || !cinturaOk || !bracoOk} />
      </Card>

      {items.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: space.sm }}>
          {items.slice(0, 20).map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ justifyContent: 'space-between', paddingVertical: space.md }}>
                <T muted style={{ width: 70 }}>{dia(m.data)}</T>
                <T variant="heading">{formatKg(m.pesoKg)}</T>
                <T muted style={{ flex: 1, textAlign: 'right' }}>
                  {[m.cinturaCm ? `cintura ${m.cinturaCm}` : '', m.bracoCm ? `braço ${m.bracoCm}` : ''].filter(Boolean).join(', ')}
                </T>
                <Ionicons
                  name="close"
                  size={20}
                  color={c.textFaint}
                  accessibilityLabel="Apagar registro"
                  onPress={() =>
                    Alert.alert('Apagar registro?', `${dia(m.data)}, ${formatKg(m.pesoKg)}`, [
                      { text: 'Cancelar', style: 'cancel' },
                      { text: 'Apagar', style: 'destructive', onPress: () => user && deleteBodyMetric(user.uid, m.id).catch(() => {}) },
                    ])
                  }
                />
              </Row>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
