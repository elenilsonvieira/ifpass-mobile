import { NativeModules, Platform } from 'react-native';
import {
  HCESession,
  NFCTagType4,
  NFCTagType4NDEFContentType,
} from 'react-native-hce';

import {
  encerrarSessaoHce,
  iniciarSessaoHce,
  sessaoHceAtiva,
} from '../HceService';

jest.mock('react-native-hce', () => ({
  HCESession: {
    getInstance: jest.fn(),
  },
  NFCTagType4: jest.fn().mockImplementation(function (this: { content: unknown }, content) {
    this.content = content;
  }),
  NFCTagType4NDEFContentType: {
    Text: 'text',
  },
}));

describe('HceService', () => {
  const session = {
    enabled: false,
    setApplication: jest.fn<Promise<void>, [unknown]>(),
    setEnabled: jest.fn<Promise<void>, [boolean]>(),
  };
  let originalPlatform: string;
  let originalHceModule: unknown;

  beforeEach(() => {
    originalPlatform = Platform.OS;
    originalHceModule = NativeModules.Hce;
    Object.defineProperty(NativeModules, 'Hce', { configurable: true, value: {} });
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    session.enabled = false;
    session.setApplication.mockReset().mockResolvedValue(undefined);
    session.setEnabled.mockReset().mockResolvedValue(undefined);
    jest.mocked(HCESession.getInstance).mockReset().mockResolvedValue(session as never);
    jest.mocked(NFCTagType4).mockClear();
  });

  afterEach(() => {
    if (originalHceModule === undefined) {
      Reflect.deleteProperty(NativeModules, 'Hce');
    } else {
      Object.defineProperty(NativeModules, 'Hce', {
        configurable: true,
        value: originalHceModule,
      });
    }
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatform,
    });
  });

  it('configura a matrícula como texto NDEF somente para leitura antes de ativar', async () => {
    await iniciarSessaoHce('005386875');

    expect(NFCTagType4).toHaveBeenCalledWith({
      type: NFCTagType4NDEFContentType.Text,
      content: '005386875',
      writable: false,
    });
    expect(session.setApplication).toHaveBeenCalledWith(
      expect.objectContaining({
        content: {
          type: NFCTagType4NDEFContentType.Text,
          content: '005386875',
          writable: false,
        },
      })
    );
    expect(session.setEnabled).toHaveBeenCalledWith(true);
    expect(session.setApplication.mock.invocationCallOrder[0]).toBeLessThan(
      session.setEnabled.mock.invocationCallOrder[0]
    );
  });

  it('rejeita matrícula vazia sem abrir uma sessão', async () => {
    await expect(iniciarSessaoHce('   ')).rejects.toThrow(
      'A matrícula não pode estar vazia.'
    );

    expect(HCESession.getInstance).not.toHaveBeenCalled();
  });

  it('desativa uma sessão HCE existente', async () => {
    await encerrarSessaoHce();

    expect(session.setEnabled).toHaveBeenCalledWith(false);
  });

  it('informa se a sessão está ativa', async () => {
    session.enabled = true;

    await expect(sessaoHceAtiva()).resolves.toBe(true);
  });

  it('recusa a emulação fora do Android', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    await expect(iniciarSessaoHce('005386875')).rejects.toThrow(
      'A emulação HCE está disponível somente no Android.'
    );
    expect(HCESession.getInstance).not.toHaveBeenCalled();
  });

  it('informa quando o módulo nativo não está instalado', async () => {
    Reflect.deleteProperty(NativeModules, 'Hce');

    await expect(sessaoHceAtiva()).rejects.toThrow(
      'O HCE nativo não está disponível. Use um build de desenvolvimento Android; o Expo Go não inclui esse módulo.'
    );
    expect(HCESession.getInstance).not.toHaveBeenCalled();
  });
});
