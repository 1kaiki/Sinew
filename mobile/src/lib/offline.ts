import AsyncStorage from '@react-native-async-storage/async-storage';

// Cópia local do que o app leu do Firestore.
//
// Por quê: no celular, o SDK web do Firestore guarda os dados só na memória.
// Se o app abrir do zero sem sinal (academia no subsolo), as listas vinham
// vazias e o perfil "sumia" (o app mandava para o cadastro). Com esta cópia,
// o app mostra a última versão conhecida até a conexão voltar.
//
// Só guarda o que veio do servidor; a fonte de verdade continua o Firestore.

const PREFIXO = 'sinew:cache:';

const chave = (uid: string, nome: string) => `${PREFIXO}${uid}:${nome}`;

export async function lerCache<T>(uid: string, nome: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(chave(uid, nome));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function gravarCache(uid: string, nome: string, valor: unknown) {
  try {
    if (valor === null || valor === undefined) await AsyncStorage.removeItem(chave(uid, nome));
    else await AsyncStorage.setItem(chave(uid, nome), JSON.stringify(valor));
  } catch {
    // Sem espaço: segue sem cópia local, como antes.
  }
}

/** Ao sair da conta, apaga as cópias (o próximo usuário do aparelho não vê nada). */
export async function limparCache() {
  try {
    const todas = await AsyncStorage.getAllKeys();
    const nossas = todas.filter((k) => k.startsWith(PREFIXO));
    if (nossas.length) await AsyncStorage.multiRemove(nossas);
  } catch {
    // nada a fazer
  }
}
