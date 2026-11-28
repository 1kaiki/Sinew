import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { createPairCode } from '@/lib/api';
import { c, space } from '@/theme/tokens';

// Pareamento: o app gera um código de 6 dígitos (vale 10 minutos). O usuário
// digita esse código na tela de configurações do Forja dentro do app Zepp.
// O Side Service troca o código por um token do dispositivo, e a partir daí
// o relógio envia os treinos para esta conta.
export default function Relogio() {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [expira, setExpira] = useState(0);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');

  async function gerar() {
    setErro('');
    setLoading(true);
    try {
      const r = await createPairCode();
      setCodigo(r.codigo);
      setExpira(r.expiraEm);
    } catch (e) {
      setErro(String((e as Error).message ?? e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Ionicons name="chevron-back" size={26} color={c.text} onPress={() => router.back()} />
      <T variant="title">Parear relógio</T>

      <Card>
        <T variant="label" muted>Como funciona</T>
        <View style={{ gap: space.xs }}>
          <T>1. Instale o Forja no Amazfit (veja o README da pasta watch).</T>
          <T>2. Gere o código abaixo.</T>
          <T>3. No app Zepp: Perfil → teu relógio → Forja → Configurações. Digite o código.</T>
          <T>4. Abra o Forja no relógio. Os treinos chegam sozinhos.</T>
        </View>
      </Card>

      {codigo ? (
        <Card highlight style={{ alignItems: 'center' }}>
          <T variant="label" accent>Código</T>
          <T variant="display" style={{ letterSpacing: 8, fontSize: 48 }}>{codigo}</T>
          <T variant="small" muted>{`Válido até ${new Date(expira).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}</T>
        </Card>
      ) : null}

      <Button title={codigo ? 'Gerar outro código' : 'Gerar código'} onPress={gerar} loading={loading} />
      {erro ? <T variant="small" style={{ color: c.bad }}>{erro}</T> : null}
    </Screen>
  );
}
