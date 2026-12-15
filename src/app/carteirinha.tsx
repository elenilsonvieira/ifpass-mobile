import React, { useEffect, useRef, useState } from 'react';
import type { AudioPlayer } from 'expo-audio';
import * as Crypto from 'expo-crypto';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Magnetometer } from 'expo-sensors';
import * as LocalAuthentication from 'expo-local-authentication';
import QRCode from 'react-native-qrcode-svg';

import StudentCard from '../components/StudentCard';
import NfcStatusCard from '../components/NfcStatusCard';
import { Estudante } from '../types/Estudante';
import { buscarDadosEstudante } from '../service/VisualizarDadosEstudante';
import { NfcSyncBus, type MensagemNFC } from '../service/nfcSync';
import {
  iniciarEmulacaoCartaoHce,
  isHceNativoDisponivel,
  pararEmulacaoCartaoHce,
} from '../service/hceService';

type StatusAcesso =
  | 'ocioso'
  | 'autenticando'
  | 'aguardando_aproximacao'
  | 'enviando_para_catraca'
  | 'liberado'
  | 'negado'
  | 'sem_resposta';

const INSTITUICAO_PADRAO =
  'Instituto Federal da Paraíba (IFPB) - Campus Guarabira';
// configuração e formato da credencial QR temporária.
const VALIDADE_QR_MS = 24 * 60 * 60 * 1000;

interface CredencialQr {
  conteudo: string;
  expiraEm: number;
}


const LIMIAR_PROXIMIDADE_MAGNETICA_UT = 18;
const LEITURAS_CONSECUTIVAS_NECESSARIAS = 2;

export default function CarteirinhaScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ matricula?: string }>();

  const [estudante, setEstudante] = useState<Estudante | null>(null);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [status, setStatus] = useState<StatusAcesso>('ocioso');
  const [motivoNegado, setMotivoNegado] = useState<string>('');
  const [horarioResposta, setHorarioResposta] = useState<string>('');
  const [catracaOnline, setCatracaOnline] = useState<boolean>(false);
  const [campoDeltaUt, setCampoDeltaUt] = useState<number>(0);
  const [hceDisponivel] = useState<boolean>(() => isHceNativoDisponivel());
  const [hceEmulando, setHceEmulando] = useState<boolean>(false);
  const [credencialQr, setCredencialQr] = useState<CredencialQr | null>(null);
  const [agora, setAgora] = useState<number>(Date.now());
  const [erroQr, setErroQr] = useState<string>('');

  const playerRef = useRef<AudioPlayer | null>(null);
  const syncBusRef = useRef<NfcSyncBus | null>(null);
  const magSubRef = useRef<ReturnType<typeof Magnetometer.addListener> | null>(
    null
  );

  const estudanteRef = useRef<Estudante | null>(null);
  const statusRef = useRef<StatusAcesso>('ocioso');
  const activeRequestIdRef = useRef<string | null>(null);
  const lastCatracaSeenRef = useRef<number>(0);
  const retryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const armedRetryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!credencialQr) return;

    const timer = setInterval(() => setAgora(Date.now()), 10000);
    return () => clearInterval(timer);
  }, [credencialQr]);

  // Refs do calibrador magnético escalar (imune a movimento/rotação)
  const amostrasBaseRef = useRef<number[]>([]);
  const baseMagRef = useRef<number | null>(null);
  const picosConsecutivosRef = useRef<number>(0);

  function atualizarStatus(novo: StatusAcesso) {
    statusRef.current = novo;
    setStatus(novo);

    const anuncios: Partial<Record<StatusAcesso, string>> = {
      aguardando_aproximacao:
        'Identidade confirmada. Aproxime o celular da catraca.',
      enviando_para_catraca: 'Aguardando resposta da catraca.',
      liberado: 'Acesso liberado pela catraca.',
      negado: 'Acesso recusado pela catraca.',
      sem_resposta: 'Catraca não respondeu. Tente novamente.',
    };
    const mensagem = anuncios[novo];
    if (mensagem) {
      AccessibilityInfo.announceForAccessibility(mensagem);
    }
  }

  function pararSensorProximidade() {
    magSubRef.current?.remove();
    magSubRef.current = null;
    amostrasBaseRef.current = [];
    baseMagRef.current = null;
    picosConsecutivosRef.current = 0;
    setCampoDeltaUt(0);
  }

  function limparTimersRede() {
    if (retryTimerRef.current) {
      clearInterval(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (armedRetryTimerRef.current) {
      clearInterval(armedRetryTimerRef.current);
      armedRetryTimerRef.current = null;
    }
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  }

  async function dispararFeedback(liberado: boolean) {
    try {
      const [Audio, Haptics] = await Promise.all([
        import('expo-audio'),
        import('expo-haptics'),
      ]);

      
      if (typeof Audio.setAudioModeAsync === 'function') {
        await Audio.setAudioModeAsync({ playsInSilentMode: true });
      }

      if (!playerRef.current) {
        playerRef.current = Audio.createAudioPlayer(
          require('../../assets/beep_acesso.wav')
        );
      }

      await playerRef.current.seekTo(0);
      playerRef.current.play();

      if (liberado) {
        await Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        );
        Vibration.vibrate(700);
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Vibration.vibrate([150, 100, 150, 100, 400]);
      }
    } catch (error) {
      console.warn('Erro ao emitir feedback sonoro/tátil:', error);
    }
  }

  // envia a matrícula via canal NFC para a Catraca e aguarda a resposta real dela
  function enviarCredencialParaCatraca(requestIdForcado?: string) {
    const alunoAtual = estudanteRef.current;
    if (!alunoAtual) return;
    if (statusRef.current === 'enviando_para_catraca') return;

    pararSensorProximidade();
    limparTimersRede();

    const requestId =
      requestIdForcado ||
      activeRequestIdRef.current ||
      `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    activeRequestIdRef.current = requestId;

    atualizarStatus('enviando_para_catraca');
    Vibration.vibrate(60);

    const credencial = {
      nome: alunoAtual.nome,
      matricula: alunoAtual.matricula,
      curso: alunoAtual.curso,
      instituicao: INSTITUICAO_PADRAO,
    };

    const transmitir = () => {
      if (
        !activeRequestIdRef.current ||
        activeRequestIdRef.current !== requestId
      ) {
        return;
      }
      syncBusRef.current?.publish({
        type: 'NFC_SEND_CREDENTIAL',
        requestId,
        aluno: credencial,
      });
    };

    transmitir();
    retryTimerRef.current = setInterval(transmitir, 900);

    timeoutTimerRef.current = setTimeout(() => {
      if (activeRequestIdRef.current === requestId) {
        limparTimersRede();
        activeRequestIdRef.current = null;
        atualizarStatus('sem_resposta');
      }
    }, 12000);
  }

  async function handleMensagemDaCatraca(msg: MensagemNFC) {
    if (msg.type === 'CATRACA_HEARTBEAT') {
      lastCatracaSeenRef.current = Date.now();
      setCatracaOnline(true);
      return;
    }

    if (msg.type === 'SYSTEM_RESET') {
      pararSensorProximidade();
      limparTimersRede();
      activeRequestIdRef.current = null;
      setMotivoNegado('');
      setHorarioResposta('');
      atualizarStatus('ocioso');
      return;
    }

    // Se a Catraca (parada) detectou a aproximação física do celular do usuário enquanto o detector estava ativo
    if (
      msg.type === 'CATRACA_PROXIMITY_TRIGGER' &&
      statusRef.current === 'aguardando_aproximacao' &&
      activeRequestIdRef.current &&
      msg.requestId === activeRequestIdRef.current
    ) {
      enviarCredencialParaCatraca(msg.requestId);
      return;
    }

    // Resposta definitiva vinda da Catraca (Liberado ou Recusado)
    if (
      msg.type === 'CATRACA_DECISION' &&
      activeRequestIdRef.current &&
      msg.requestId === activeRequestIdRef.current
    ) {
      lastCatracaSeenRef.current = Date.now();
      setCatracaOnline(true);
      pararSensorProximidade();
      limparTimersRede();
      activeRequestIdRef.current = null;
      setHorarioResposta(msg.horario || new Date().toLocaleTimeString('pt-BR'));

      if (msg.resultado === 'liberado') {
        setMotivoNegado('');
        atualizarStatus('liberado');
        await dispararFeedback(true);
      } else {
        setMotivoNegado(msg.motivo || 'Entrada recusada pela catraca');
        atualizarStatus('negado');
        await dispararFeedback(false);
      }
    }
  }

  // Carrega dados do estudante (com a matrícula vinda da tela de login)
  useEffect(() => {
    async function carregarDados() {
      try {
        const matriculaParam =
          typeof params.matricula === 'string' ? params.matricula : undefined;
        const dados = await buscarDadosEstudante(matriculaParam);
        setEstudante(dados);
        estudanteRef.current = dados;
      } catch (error) {
        console.error('Erro ao buscar dados do estudante:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarDados();
  }, [params.matricula]);

  // Inicializa o barramento NFC em tempo real com o 2º celular (Catraca)
  useEffect(() => {
    const bus = new NfcSyncBus('usuario', (msg) => {
      handleMensagemDaCatraca(msg);
    });
    bus.start();
    syncBusRef.current = bus;

    const pingInicial = setTimeout(() => {
      bus.publish({ type: 'ALUNO_PING' });
    }, 500);

    const checkCatraca = setInterval(() => {
      bus.publish({ type: 'ALUNO_PING' });
      if (Date.now() - lastCatracaSeenRef.current > 8000) {
        setCatracaOnline(false);
      }
    }, 3500);

    return () => {
      clearTimeout(pingInicial);
      clearInterval(checkCatraca);
      pararSensorProximidade();
      limparTimersRede();
      pararEmulacaoCartaoHce();
      bus.publish({ type: 'NFC_DISARMED' });
      bus.stop();
      playerRef.current?.release();
      playerRef.current = null;
    };
  }, []);

  async function autenticarDispositivo(): Promise<boolean> {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        return window.confirm(
          'IFPass: Confirme sua identidade para liberar a carteirinha NFC.'
        );
      }
      return true;
    }

    try {
      const nivelSeguranca = await LocalAuthentication.getEnrolledLevelAsync();

      if (nivelSeguranca === LocalAuthentication.SecurityLevel.NONE) {
        Alert.alert(
          'Segurança necessária',
          'Cadastre uma biometria (Face ID / Digital) ou senha de desbloqueio no seu celular para usar a carteirinha NFC.'
        );
        return false;
      }

      const resultado = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirme para liberar a carteirinha NFC',
        promptSubtitle: 'IFPass • Carteira Digital',
        promptDescription:
          'Use sua biometria ou senha do celular para enviar sua matrícula à catraca',
        cancelLabel: 'Cancelar',
        fallbackLabel: 'Usar senha do celular',
        disableDeviceFallback: false,
      });

      if (resultado.success) {
        try {
          const Haptics = await import('expo-haptics');
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } catch {}
        return true;
      }

      if (
        resultado.error !== 'user_cancel' &&
        resultado.error !== 'app_cancel' &&
        resultado.error !== 'system_cancel'
      ) {
        Alert.alert(
          'Autenticação não concluída',
          'Não foi possível validar sua biometria ou senha do celular. Tente novamente.'
        );
      }

      return false;
    } catch (error) {
      console.warn('Erro na autenticação local:', error);
      Alert.alert(
        'Erro de autenticação',
        'Não foi possível abrir a verificação de biometria/senha do aparelho.'
      );
      return false;
    }
  }

  /* =========================================================================
   * ATIVAR DETECTOR NFC (DIRETO NA TELA DA CARTEIRINHA):
   * - Não libera ao clicar e NÃO usa sensor de movimento (Accelerometer).
   * - Usa magnitude escalar do campo magnético (|B|) para detectar quando
   *   você aproxima fisicamente este celular do outro celular (Catraca).
   * - Ao aproximar, envia a matrícula para a Catraca e aguarda a resposta!
   * ========================================================================= */

  async function ativarDetectorNFC() {
    if (statusRef.current === 'autenticando') {
      return;
    }

    if (
      statusRef.current === 'aguardando_aproximacao' ||
      statusRef.current === 'enviando_para_catraca'
    ) {
      reiniciar();
      return;
    }

    const alunoAtual = estudanteRef.current;
    if (!alunoAtual) return;

    pararSensorProximidade();
    limparTimersRede();
    setMotivoNegado('');
    setHorarioResposta('');
    atualizarStatus('autenticando');

    const autenticado = await autenticarDispositivo();
    if (!autenticado) {
      atualizarStatus('ocioso');
      return;
    }

    const requestId = `nfc_${Date.now()}_${Math.random()
      .toString(36)
      .substring(2, 6)}`;
    activeRequestIdRef.current = requestId;
    atualizarStatus('aguardando_aproximacao');

    const credencialAtual = {
      nome: alunoAtual.nome,
      matricula: alunoAtual.matricula,
      curso: alunoAtual.curso,
      instituicao: INSTITUICAO_PADRAO,
    };

    // 1. Modo Hardware Real (Android HCE): transforma o celular em cartão NFC Type 4
    //    legível diretamente pelo módulo PN532 da catraca física.
    if (hceDisponivel) {
      const emulando = await iniciarEmulacaoCartaoHce(credencialAtual, {
        onConectado: () => {
          Vibration.vibrate(40);
        },
        onLidoPeloLeitor: async () => {
          if (statusRef.current !== 'aguardando_aproximacao') return;
          pararSensorProximidade();
          limparTimersRede();
          activeRequestIdRef.current = null;
          await pararEmulacaoCartaoHce();
          setHceEmulando(false);
          setMotivoNegado('');
          setHorarioResposta(new Date().toLocaleTimeString('pt-BR'));
          atualizarStatus('liberado');
          await dispararFeedback(true);
        },
        onRespostaEscrita: async (conteudoBruto: string) => {
          try {
            const parsed = JSON.parse(conteudoBruto);
            if (parsed?.app === 'IFPASS_RES') {
              pararSensorProximidade();
              limparTimersRede();
              activeRequestIdRef.current = null;
              await pararEmulacaoCartaoHce();
              setHceEmulando(false);
              setHorarioResposta(
                parsed.horario || new Date().toLocaleTimeString('pt-BR')
              );
              if (parsed.resultado === 'liberado') {
                setMotivoNegado('');
                atualizarStatus('liberado');
                await dispararFeedback(true);
              } else {
                setMotivoNegado(parsed.motivo || 'Entrada recusada pela catraca');
                atualizarStatus('negado');
                await dispararFeedback(false);
              }
            }
          } catch {}
        },
      });
      setHceEmulando(emulando);
      if (emulando) {
        // Com HCE nativo ativo, o módulo PN532 lê a tag NFC Type 4 diretamente do chip Android
        return;
      }
    }

    // 2. Fallback para Expo Go / Simulador de Catraca (quando HCE nativo não está disponível)
    const transmitirSinalArmado = () => {
      if (
        activeRequestIdRef.current !== requestId ||
        statusRef.current !== 'aguardando_aproximacao'
      ) {
        return;
      }

      syncBusRef.current?.publish({
        type: 'NFC_ARMED',
        requestId,
        aluno: credencialAtual,
      });
    };

    transmitirSinalArmado();
    armedRetryTimerRef.current = setInterval(transmitirSinalArmado, 1000);

    try {
      const magDisponivel = await Magnetometer.isAvailableAsync();
      if (!magDisponivel) {
        return;
      }

      Magnetometer.setUpdateInterval(80);
      magSubRef.current = Magnetometer.addListener(({ x, y, z }) => {
        if (statusRef.current !== 'aguardando_aproximacao') return;

        // Magnitude escalar |B| = sqrt(x² + y² + z²): constante mesmo girando/movendo o celular no ar!
        const mag = Math.sqrt(x * x + y * y + z * z);

        if (baseMagRef.current === null) {
          amostrasBaseRef.current.push(mag);
          if (amostrasBaseRef.current.length >= 5) {
            const soma = amostrasBaseRef.current.reduce((acc, v) => acc + v, 0);
            baseMagRef.current = soma / amostrasBaseRef.current.length;
          }
          return;
        }

        const delta = Math.abs(mag - baseMagRef.current);
        setCampoDeltaUt(delta);

        if (delta >= LIMIAR_PROXIMIDADE_MAGNETICA_UT) {
          picosConsecutivosRef.current += 1;
          if (
            picosConsecutivosRef.current >= LEITURAS_CONSECUTIVAS_NECESSARIAS
          ) {
            // Aproximação física entre os 2 celulares detectada! Envia a matrícula para a Catraca!
            enviarCredencialParaCatraca(requestId);
          }
        } else {
          picosConsecutivosRef.current = 0;
          // Adaptação suave apenas para pequenas variações ambientais (< 8 µT)
          if (delta < 8) {
            baseMagRef.current = baseMagRef.current * 0.96 + mag * 0.04;
          }
        }
      });
    } catch (error) {
      console.warn('Magnetômetro indisponível:', error);
    }
  }

  function reiniciar() {
    pararSensorProximidade();
    limparTimersRede();
    pararEmulacaoCartaoHce();
    setHceEmulando(false);
    activeRequestIdRef.current = null;
    setMotivoNegado('');
    setHorarioResposta('');
    atualizarStatus('ocioso');
    syncBusRef.current?.publish({ type: 'NFC_DISARMED' });
  }

  function gerarQrTemporario() {
    const alunoAtual = estudanteRef.current;
    if (!alunoAtual?.matricula) {
      setErroQr('Não foi possível identificar a matrícula para gerar o QR Code.');
      return;
    }

    try {
      const emitidoEm = Date.now();
      const expiraEm = emitidoEm + VALIDADE_QR_MS;
      const token = Array.from(Crypto.getRandomBytes(16), (byte) =>
        byte.toString(16).padStart(2, '0')
      ).join('');

      setCredencialQr({
        conteudo: JSON.stringify({
          tipo: 'ifpass-acesso-temporario',
          versao: 1,
          matricula: alunoAtual.matricula,
          emitidoEm,
          expiraEm,
          token,
        }),
        expiraEm,
      });
      setAgora(emitidoEm);
      setErroQr('');
      AccessibilityInfo.announceForAccessibility(
        'QR Code temporário gerado com sucesso.'
      );
    } catch (error) {
      console.error('Erro ao gerar QR Code temporário:', error);
      setErroQr('Não foi possível gerar o QR Code. Tente novamente.');
      AccessibilityInfo.announceForAccessibility(
        'Não foi possível gerar o QR Code.'
      );
    }
  }

  function sair() {
    reiniciar();
    router.replace('/login');
  }

  const autenticando = status === 'autenticando';
  const detectorAtivo = status === 'aguardando_aproximacao';
  const enviando = status === 'enviando_para_catraca';
  const qrExpirado = credencialQr !== null && agora >= credencialQr.expiraEm;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.container}>
        {/* Cabeçalho */}
        <View style={styles.headerRow}>
          <View style={{ width: 56 }} />
          <Text style={styles.tituloHeader} accessibilityRole="header">
            IFPASS
          </Text>
          <TouchableOpacity
            onPress={sair}
            style={styles.botaoSair}
            accessibilityRole="button"
            accessibilityLabel="Sair"
            accessibilityHint="Encerra a sessão da carteirinha e retorna para o login"
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Text style={styles.textoSair}>Sair</Text>
          </TouchableOpacity>
        </View>

        {carregando ? (
          <View
            style={styles.loadingContainer}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Carregando dados da carteirinha"
          >
            <ActivityIndicator size="large" color="#1B5E20" />
            <Text style={styles.loadingText}>
              Carregando dados da carteirinha...
            </Text>
          </View>
        ) : estudante ? (
          <>
            {/* Carteirinha Estudantil */}
            <StudentCard {...estudante} />

            {/* Fallback de acesso por QR Code temporário, independente do NFC. */}
            <View style={styles.qrCard}>
              <Text style={styles.qrTitulo} accessibilityRole="header">
                Acesso sem NFC
              </Text>
              <Text style={styles.qrDescricao}>
                Gere um QR Code temporário para apresentar na portaria ou em
                uma catraca com leitor óptico.
              </Text>

              {credencialQr && !qrExpirado && (
                <>
                  <View
                    style={styles.qrMoldura}
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel={`QR Code temporário para acesso na portaria. Válido até ${new Date(
                      credencialQr.expiraEm
                    ).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`}
                  >
                    <QRCode
                      value={credencialQr.conteudo}
                      size={216}
                      quietZone={12}
                      color="#0F172A"
                      backgroundColor="#FFFFFF"
                    />
                  </View>
                  <Text style={styles.qrValidade}>
                    Válido até{' '}
                    {new Date(credencialQr.expiraEm).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </>
              )}

              {qrExpirado && (
                <Text
                  style={styles.qrExpirado}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                >
                  Este QR Code expirou. Gere um novo para acessar.
                </Text>
              )}

              <TouchableOpacity
                style={styles.botaoQr}
                onPress={gerarQrTemporario}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={
                  credencialQr && !qrExpirado
                    ? 'Gerar novo QR Code'
                    : 'Gerar QR temporário'
                }
                accessibilityHint="Gera um código QR temporário alternativo ao NFC para leitura óptica"
              >
                <Text style={styles.botaoQrTexto}>
                  {credencialQr && !qrExpirado
                    ? 'Gerar novo QR Code'
                    : 'Gerar QR temporário'}
                </Text>
              </TouchableOpacity>

              {erroQr !== '' && (
                <Text
                  style={styles.erroQr}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                >
                  {erroQr}
                </Text>
              )}
              <Text style={styles.qrAviso}>
                Código temporário local; a validação de acesso depende do
                leitor/servidor da instituição.
              </Text>
            </View>

            {/* Status do Sensor NFC + Conexão com a Catraca */}
            <NfcStatusCard
              catracaOnline={catracaOnline}
              detectorAtivo={detectorAtivo}
              campoDeltaUt={campoDeltaUt}
              hceDisponivel={hceDisponivel}
              hceEmulando={hceEmulando}
            />

            {/* Bloco de Feedback de Acesso da Catraca */}
            <View
              accessible
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.statusCard,
                autenticando && styles.statusCardAutenticando,
                status === 'aguardando_aproximacao' && styles.statusCardAtivo,
                status === 'liberado' && styles.statusCardLiberado,
                status === 'negado' && styles.statusCardNegado,
              ]}
            >
              <View style={styles.statusLinha}>
                <View
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                  style={[
                    styles.indicador,
                    autenticando && styles.indicadorAlerta,
                    detectorAtivo && styles.indicadorAtivo,
                    enviando && styles.indicadorEnviando,
                    status === 'liberado' && styles.indicadorLiberado,
                    status === 'negado' && styles.indicadorNegado,
                    status === 'sem_resposta' && styles.indicadorAlerta,
                  ]}
                />
                <Text
                  style={[
                    styles.statusTexto,
                    autenticando && styles.textoAlerta,
                    detectorAtivo && styles.textoAzul,
                    enviando && styles.textoAzul,
                    status === 'liberado' && styles.textoVerde,
                    status === 'negado' && styles.textoVermelho,
                    status === 'sem_resposta' && styles.textoAlerta,
                  ]}
                >
                  {status === 'ocioso' && 'Protegido por biometria / senha'}
                  {status === 'autenticando' &&
                    'Confirmando biometria / senha...'}
                  {status === 'aguardando_aproximacao' &&
                    'Identidade confirmada • Aproxime da Catraca'}
                  {status === 'enviando_para_catraca' &&
                    'Aguardando resposta da Catraca...'}
                  {status === 'liberado' && '✓ Acesso Liberado'}
                  {status === 'negado' && '✕ Acesso Recusado'}
                  {status === 'sem_resposta' && '⚠ Catraca não respondeu'}
                </Text>
                {(autenticando || enviando) && (
                  <ActivityIndicator
                    size="small"
                    color={autenticando ? '#B45309' : '#1D4ED8'}
                    style={{ marginLeft: 6 }}
                  />
                )}
              </View>

              {status === 'negado' && motivoNegado !== '' && (
                <Text style={styles.motivoTexto}>{motivoNegado}</Text>
              )}

              {(status === 'liberado' || status === 'negado') &&
                horarioResposta !== '' && (
                  <Text style={styles.horarioTexto}>
                    Confirmado pela catraca às {horarioResposta}
                  </Text>
                )}
            </View>

            {/* Botão Principal na própria tela da Carteirinha */}
            <View style={styles.acoesContainer}>
              <TouchableOpacity
                style={[
                  styles.botaoPrincipal,
                  autenticando && styles.botaoAutenticando,
                  detectorAtivo && styles.botaoAtivo,
                  enviando && styles.botaoEnviando,
                  status === 'liberado' && styles.botaoLiberado,
                  status === 'negado' && styles.botaoNegado,
                ]}
                onPress={ativarDetectorNFC}
                disabled={autenticando}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: autenticando,
                  busy: autenticando || enviando,
                }}
                accessibilityLabel={
                  status === 'ocioso'
                    ? 'Detectar Acesso via NFC'
                    : status === 'autenticando'
                    ? 'Verificando biometria ou senha'
                    : status === 'aguardando_aproximacao'
                    ? 'Aproxime da Catraca. Toque para cancelar'
                    : status === 'enviando_para_catraca'
                    ? 'Validando matrícula na Catraca'
                    : status === 'liberado'
                    ? 'Detectar Novo Acesso via NFC'
                    : 'Tentar Novamente'
                }
                accessibilityHint="Solicita biometria ou senha do aparelho e ativa o NFC para aproximação na catraca"
              >
                <Text style={styles.botaoTexto}>
                  {status === 'ocioso' && '🔒 Detectar Acesso (NFC)'}
                  {status === 'autenticando' && 'Verificando biometria / senha...'}
                  {status === 'aguardando_aproximacao' &&
                    'Aproxime da Catraca... (Cancelar)'}
                  {status === 'enviando_para_catraca' &&
                    'Validando matrícula na Catraca...'}
                  {status === 'liberado' && '🔒 Detectar Novo Acesso'}
                  {status === 'negado' && 'Tentar Novamente'}
                  {status === 'sem_resposta' && 'Tentar Novamente'}
                </Text>
              </TouchableOpacity>

              {detectorAtivo && (
                <TouchableOpacity
                  style={styles.botaoManual}
                  onPress={() => enviarCredencialParaCatraca()}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Enviar matrícula manualmente"
                  accessibilityHint="Envia a matrícula imediatamente caso a aproximação magnética não responda"
                >
                  <Text style={styles.botaoManualTexto}>
                    Enviar matrícula agora (fallback sem proximidade magnética)
                  </Text>
                </TouchableOpacity>
              )}

              {status !== 'ocioso' && (
                <TouchableOpacity
                  style={styles.botaoReset}
                  onPress={reiniciar}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Reiniciar leitura NFC"
                  accessibilityHint="Cancela a tentativa atual e retorna ao estado inicial"
                >
                  <Text style={styles.resetTexto}>Reiniciar</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        ) : (
          <Text style={styles.erroText}>
            Não foi possível carregar os dados.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6F8',
  },
  container: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  tituloHeader: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1B5E20',
    textAlign: 'center',
  },
  botaoSair: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoSair: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 10,
    color: '#555',
    fontSize: 14,
  },
  erroText: {
    textAlign: 'center',
    color: '#D93025',
    marginTop: 20,
    fontSize: 14,
  },

  /* Status */
  statusCard: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  statusCardAtivo: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  statusCardAutenticando: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  statusCardLiberado: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  statusCardNegado: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  statusLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  indicador: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#94A3B8',
  },
  indicadorAtivo: {
    backgroundColor: '#2563EB',
  },
  indicadorEnviando: {
    backgroundColor: '#2563EB',
  },
  indicadorLiberado: {
    backgroundColor: '#16A34A',
  },
  indicadorNegado: {
    backgroundColor: '#DC2626',
  },
  indicadorAlerta: {
    backgroundColor: '#F59E0B',
  },
  statusTexto: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
  },
  textoAzul: {
    color: '#1D4ED8',
  },
  textoVerde: {
    color: '#15803D',
  },
  textoVermelho: {
    color: '#B91C1C',
  },
  textoAlerta: {
    color: '#92400E',
  },
  motivoTexto: {
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  horarioTexto: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },

  /* QR Code temporário */
  qrCard: {
    marginTop: 16,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
  },
  qrTitulo: {
    color: '#1F2937',
    fontSize: 17,
    fontWeight: '700',
  },
  qrDescricao: {
    marginTop: 6,
    marginBottom: 14,
    color: '#475569',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  qrMoldura: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrValidade: {
    marginTop: 10,
    color: '#15803D',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  qrExpirado: {
    marginVertical: 8,
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  botaoQr: {
    width: '100%',
    marginTop: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#166534',
  },
  botaoQrTexto: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  erroQr: {
    marginTop: 8,
    color: '#B91C1C',
    fontSize: 12,
    textAlign: 'center',
  },
  qrAviso: {
    marginTop: 10,
    color: '#475569',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },

  /* Ações */
  acoesContainer: {
    marginTop: 18,
    gap: 10,
  },
  botaoPrincipal: {
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  botaoAtivo: {
    backgroundColor: '#2563EB',
  },
  botaoAutenticando: {
    backgroundColor: '#B45309',
  },
  botaoEnviando: {
    backgroundColor: '#1D4ED8',
  },
  botaoLiberado: {
    backgroundColor: '#16A34A',
  },
  botaoNegado: {
    backgroundColor: '#DC2626',
  },
  botaoTexto: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  botaoManual: {
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoManualTexto: {
    color: '#1E293B',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  botaoReset: {
    minHeight: 44,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetTexto: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
  },
});
