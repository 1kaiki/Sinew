import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Lado da foto de perfil em pixels. Basta para o avatar e fica com uns 30 KB. */
export const FOTO_LADO = 256;

/**
 * Abre a galeria (no iPhone pela web, o próprio Safari oferece também tirar
 * foto), recorta o centro em quadrado e reduz para 256x256 em JPEG.
 * Devolve a data URL ou null se a pessoa cancelar.
 */
export async function escolherFotoDePerfil(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const lado = Math.min(a.width || FOTO_LADO, a.height || FOTO_LADO);
  const ctx = ImageManipulator.manipulate(a.uri);
  if (a.width && a.height && a.width !== a.height) {
    ctx.crop({ originX: Math.round((a.width - lado) / 2), originY: Math.round((a.height - lado) / 2), width: lado, height: lado });
  }
  ctx.resize({ width: FOTO_LADO, height: FOTO_LADO });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}
