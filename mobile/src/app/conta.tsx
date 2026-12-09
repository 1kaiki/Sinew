import { sendPasswordResetEmail } from 'firebase/auth';
import { useState } from 'react';
import { Share } from 'react-native';
import { Alert } from '@/lib/alert';

import { BackHeader, Button, Card, Screen, T } from '@/components/ui';
import { deleteAccount, exportMyData } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { garantirAutorizacaoIA, salvarAutorizacaoIA } from '@/lib/consentimentoIA';
import { auth } from '@/lib/firebase';
import { dataCurta } from '@/lib/format';
import { space } from '@/theme/tokens';

// Conta e privacidade: trocar senha, exportar e apagar os dados (LGPD).
export default function Conta() {
  const { user, profile, logout } = useAuth();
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
      <Card style={{ gap: space.sm }}>
        <T variant="field" muted>IA do coach e do cardápio</T>
        <T>
          {profile?.iaAutorizadaEm
            ? `Autorizada em ${dataCurta(profile.iaAutorizadaEm)}. Suas perguntas e um resumo dos seus treinos, medidas e dieta vão para a IA da Anthropic quando você usa o coach ou o cardápio.`
            : 'Desligada. O coach e o cardápio só funcionam depois que você autorizar.'}
        </T>
        <Button
          small
          variant="secondary"
          title={profile?.iaAutorizadaEm ? 'Desligar a IA' : 'Autorizar a IA'}
          onPress={() => {
            if (!user) return;
            if (profile?.iaAutorizadaEm) salvarAutorizacaoIA(user.uid, false).catch(() => {});
            else garantirAutorizacaoIA(user.uid, profile);
          }}
        />
      </Card>
      <Button variant="secondary" title="Exportar meus dados" onPress={exportar} loading={exportando} />
      <T variant="small" muted>Gera um arquivo com tudo o que o Sinew guarda sobre você.</T>
      <Button variant="danger" title="Apagar minha conta" onPress={apagar} loading={apagando} style={{ marginTop: space.xl }} />
    </Screen>
  );
}
