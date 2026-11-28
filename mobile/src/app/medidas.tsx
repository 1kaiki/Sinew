import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Row, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { addBodyMetric, saveProfile, useBodyMetrics } from '@/lib/db';
import { formatDate, formatKg } from '@/lib/format';
import { c } from '@/theme/tokens';

export default function Medidas() {
  const { user, profile } = useAuth();
  const { items } = useBodyMetrics(user?.uid);
  const [peso, setPeso] = useState('');
  const [cintura, setCintura] = useState('');
  const [braco, setBraco] = useState('');
  const [saving, setSaving] = useState(false);
  const n = (s: string) => Number(s.replace(',', '.'));

  async function salvar() {
    if (!user) return;
    setSaving(true);
    await addBodyMetric(user.uid, {
      data: Date.now(),
      pesoKg: n(peso),
      ...(cintura ? { cinturaCm: n(cintura) } : {}),
      ...(braco ? { bracoCm: n(braco) } : {}),
    });
    // O peso mais recente também atualiza o perfil, que a dieta e a IA usam.
    if (profile) await saveProfile(user.uid, { ...profile, pesoKg: n(peso) });
    setPeso('');
    setCintura('');
    setBraco('');
    setSaving(false);
  }

  return (
    <Screen>
      <Ionicons name="chevron-back" size={26} color={c.text} onPress={() => router.back()} />
      <T variant="title">Peso e medidas</T>
      <Input label="Peso (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" />
      <Row>
        <View style={{ flex: 1 }}><Input label="Cintura (cm)" value={cintura} onChangeText={setCintura} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Braço (cm)" value={braco} onChangeText={setBraco} keyboardType="decimal-pad" /></View>
      </Row>
      <Button title="Registrar" onPress={salvar} loading={saving} disabled={!(n(peso) > 30)} />

      {items.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">{formatKg(m.pesoKg)}</T>
            <T muted variant="small">{formatDate(m.data)}</T>
          </Row>
          {m.cinturaCm || m.bracoCm ? (
            <T variant="small" muted>
              {[m.cinturaCm ? `cintura ${m.cinturaCm} cm` : '', m.bracoCm ? `braço ${m.bracoCm} cm` : ''].filter(Boolean).join(' · ')}
            </T>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
