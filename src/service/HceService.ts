import { NativeModules, Platform } from 'react-native';

function obterBibliotecaHce(): typeof import('react-native-hce') {
  if (Platform.OS !== 'android') {
    throw new Error('A emulação HCE está disponível somente no Android.');
  }

  if (!NativeModules.Hce) {
    throw new Error(
      'O HCE nativo não está disponível. Use um build de desenvolvimento Android; o Expo Go não inclui esse módulo.'
    );
  }

  // Keep the native package lazy so Expo Go can load routes without HCE installed.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-hce') as typeof import('react-native-hce');
}

export async function iniciarSessaoHce(matricula: string): Promise<void> {
  if (!matricula.trim()) {
    throw new Error('A matrícula não pode estar vazia.');
  }

  const { HCESession, NFCTagType4, NFCTagType4NDEFContentType } = obterBibliotecaHce();
  const sessao = await HCESession.getInstance();
  const tag = new NFCTagType4({
    type: NFCTagType4NDEFContentType.Text,
    content: matricula,
    writable: false,
  });

  await sessao.setApplication(tag);
  await sessao.setEnabled(true);
}

export async function encerrarSessaoHce(): Promise<void> {
  const { HCESession } = obterBibliotecaHce();
  const sessao = await HCESession.getInstance();
  await sessao.setEnabled(false);
}

export async function sessaoHceAtiva(): Promise<boolean> {
  const { HCESession } = obterBibliotecaHce();
  const sessao = await HCESession.getInstance();
  return sessao.enabled;
}
