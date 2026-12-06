import { NativeModules, Platform } from 'react-native';

export interface CredencialHce {
  matricula: string;
  nome: string;
  curso: string;
  instituicao: string;
}

export interface HceCallbacks {
  onConectado?: () => void;
  onLidoPeloLeitor?: () => void;
  onRespostaEscrita?: (conteudoBruto: string) => void;
  onDesconectado?: () => void;
}

/**
 * AID padrão NFC Forum Type 4 Tag (NDEF) configurado em plugins/withHceNfc.js.
 * O módulo PN532 seleciona este AID (00 A4 04 00 07 D2 76 00 00 85 01 01 00)
 * e lê o registro NDEF contendo a credencial (matrícula) do estudante.
 */
export const HCE_NDEF_AID = 'D2760000850101';

let sessaoHceCache: any = null;
let listenersRegistrados = false;
let callbacksAtuais: HceCallbacks | null = null;
let emulacaoAtiva = false;

/**
 * Verifica com segurança se o módulo nativo Android HCE (react-native-hce)
 * está disponível nesta build (Development Build / APK Android).
 * No Expo Go, iOS ou Web retorna false sem quebrar o aplicativo.
 */
export function isHceNativoDisponivel(): boolean {
  return Platform.OS === 'android' && Boolean(NativeModules?.Hce);
}

/**
 * Formata o payload NDEF Text que o módulo PN532 lerá do celular via HCE.
 */
export function montarPayloadCredencialHce(credencial: CredencialHce): string {
  return JSON.stringify({
    app: 'IFPASS',
    matricula: credencial.matricula,
    nome: credencial.nome,
    curso: credencial.curso,
  });
}

/**
 * Ativa o Android Host Card Emulation (HCE), transformando o celular em um
 * cartão NFC Forum Type 4 legível pelo módulo PN532 da catraca.
 */
export async function iniciarEmulacaoCartaoHce(
  credencial: CredencialHce,
  callbacks?: HceCallbacks
): Promise<boolean> {
  if (!isHceNativoDisponivel()) {
    return false;
  }

  try {
    const { HCESession, NFCTagType4, NFCTagType4NDEFContentType } = await import(
      'react-native-hce'
    );

    const session = sessaoHceCache || (await HCESession.getInstance());
    sessaoHceCache = session;
    callbacksAtuais = callbacks || null;

    // Registra os listeners apenas uma vez para evitar duplicação (workaround p/ react-native-hce)
    if (!listenersRegistrados) {
      listenersRegistrados = true;

      session.on(HCESession.Events.HCE_STATE_CONNECTED, () => {
        if (!emulacaoAtiva) return;
        callbacksAtuais?.onConectado?.();
      });

      session.on(HCESession.Events.HCE_STATE_READ, () => {
        if (!emulacaoAtiva) return;
        callbacksAtuais?.onLidoPeloLeitor?.();
      });

      session.on(HCESession.Events.HCE_STATE_WRITE_FULL, () => {
        if (!emulacaoAtiva) return;
        const appTag: any = session.application;
        const rawContent: string | undefined = appTag?.content?.content;
        if (rawContent) {
          callbacksAtuais?.onRespostaEscrita?.(rawContent);
        }
      });

      session.on(HCESession.Events.HCE_STATE_DISCONNECTED, () => {
        if (!emulacaoAtiva) return;
        callbacksAtuais?.onDesconectado?.();
      });
    }

    const tag = new NFCTagType4({
      type: NFCTagType4NDEFContentType.Text,
      content: montarPayloadCredencialHce(credencial),
      writable: true,
    });

    await session.setApplication(tag);
    await session.setEnabled(true);
    emulacaoAtiva = true;

    return true;
  } catch (error) {
    console.warn('Erro ao ativar emulação HCE:', error);
    emulacaoAtiva = false;
    return false;
  }
}

/**
 * Desativa o Android Host Card Emulation (HCE) imediatamente, impedindo
 * que o cartão virtual continue sendo lido fora do momento autorizado.
 */
export async function pararEmulacaoCartaoHce(): Promise<void> {
  emulacaoAtiva = false;
  callbacksAtuais = null;

  if (!isHceNativoDisponivel() || !sessaoHceCache) {
    return;
  }

  try {
    await sessaoHceCache.setEnabled(false);
  } catch (error) {
    console.warn('Erro ao desativar emulação HCE:', error);
  }
}
