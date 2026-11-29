import { Platform } from 'react-native';
import {
  HCESession,
  NFCTagType4,
  NFCTagType4NDEFContentType,
} from 'react-native-hce';

async function obterSessaoAndroid(): Promise<HCESession> {
  if (Platform.OS !== 'android') {
    throw new Error('A emulação HCE está disponível somente no Android.');
  }

  return HCESession.getInstance();
}

export async function iniciarSessaoHce(matricula: string): Promise<void> {
  if (!matricula.trim()) {
    throw new Error('A matrícula não pode estar vazia.');
  }

  const sessao = await obterSessaoAndroid();
  const tag = new NFCTagType4({
    type: NFCTagType4NDEFContentType.Text,
    content: matricula,
    writable: false,
  });

  await sessao.setApplication(tag);
  await sessao.setEnabled(true);
}

export async function encerrarSessaoHce(): Promise<void> {
  const sessao = await obterSessaoAndroid();
  await sessao.setEnabled(false);
}

export async function sessaoHceAtiva(): Promise<boolean> {
  const sessao = await obterSessaoAndroid();
  return sessao.enabled;
}
