import { Redirect } from 'expo-router';

// O Expo Router cria /_sitemap com a lista de todas as telas. No app publicado
// isso não serve para ninguém: manda para o início.
export default function SemSitemap() {
  return <Redirect href="/" />;
}
