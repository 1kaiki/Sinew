import { sendPasswordResetEmail } from 'firebase/auth';
import { useState } from 'react';
import { Share } from 'react-native';
import { Alert } from '@/lib/alert';

import { BackHeader, Button, Card, Screen, T } from '@/components/ui';
import { deleteAccount, exportMyData } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { auth } from '@/lib/firebase';
import { space } from '@/theme/tokens';

// Conta e privacidade: trocar senha, exportar e apagar os dados (LGPD).
export default function Conta() {
  const { user, logout } = useAuth();
  const [exportando, setExportando] = useState(false);
  const [apagando, setApagando] = useState(false);

  async function trocarSenha() {
    if (!user?.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      Alert.alert('E-mail enviado', `Mandamos um link para ${user.email} trocar a senha.`);
    } catch (e) {
      Alert.alert('Não deu certo', String((e as Error).message ?? e));
    }
  }

  async function exportar() {
    setExportando(true);
    try {
      const dados = await exportMyData();
      await Share.share({ title: 'Meus dados do Sinew', message: JSON.stringify(dados, null, 2) });
    } catch (e) {
      Alert.alert('Não deu pra exportar', String((e as Error).message ?? e));
    } finally {
      setExportando(false);
    }
  }

  function apagar() {
    Alert.alert(
      'Apagar conta?',
      'Apaga para sempre seu perfil, treinos, histórico, medidas, dieta, conversas com o coach e relógios pareados. Não dá pra desfazer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo',
          style: 'destructive',
          onPress: async () => {
            setApagando(true);
            try {
              await deleteAccount();
              await logout();
            } catch (e) {
              setApagando(false);
              Alert.alert('Não deu pra apagar', String((e as Error).message ?? e));
            }
          },
        },
      ],
    );
  }

  return (
    <Screen>
      <BackHeader title="Conta e privacidade" />
      <Card>
        <T variant="field" muted>E-mail</T>
        <T variant="heading">{user?.email ?? '—'}</T>
      </Card>
      <Button variant="secondary" title="Trocar senha" onPress={trocarSenha} />
      <Button variant="secondary" title="Exportar meus dados" onPress={exportar} loading={exportando} />
      <T variant="small" muted>Gera um arquivo com tudo o que o Sinew guarda sobre você.</T>
      <Button variant="danger" title="Apagar minha conta" onPress={apagar} loading={apagando} style={{ marginTop: space.xl }} />
    </Screen>
  );
}
