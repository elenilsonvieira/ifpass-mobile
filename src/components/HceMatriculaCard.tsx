import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  encerrarSessaoHce,
  iniciarSessaoHce,
  sessaoHceAtiva,
} from '../service/HceService';

interface HceMatriculaCardProps {
  matricula: string;
}

export default function HceMatriculaCard({ matricula }: HceMatriculaCardProps) {
  const [ativa, setAtiva] = useState(false);
  const [carregando, setCarregando] = useState(Platform.OS === 'android');
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    let montado = true;
    sessaoHceAtiva()
      .then((estado) => {
        if (montado) {
          setAtiva(estado);
        }
      })
      .catch((error: unknown) => {
        if (montado) {
          setErro(error instanceof Error ? error.message : 'Não foi possível consultar o HCE.');
        }
      })
      .finally(() => {
        if (montado) {
          setCarregando(false);
        }
      });

    return () => {
      montado = false;
    };
  }, []);

  async function alternarSessao() {
    setCarregando(true);
    setErro(null);

    try {
      if (ativa) {
        await encerrarSessaoHce();
        setAtiva(false);
      } else {
        await iniciarSessaoHce(matricula);
        setAtiva(true);
      }
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível alterar a sessão HCE.');
    } finally {
      setCarregando(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.titulo}>Carteirinha por NFC</Text>
      <Text style={styles.descricao}>
        {Platform.OS === 'android'
          ? 'Ative a emulação para apresentar sua matrícula à leitora.'
          : 'A emulação HCE está disponível somente no Android.'}
      </Text>

      {Platform.OS === 'android' && (
        <>
          <Pressable
            accessibilityRole="button"
            disabled={carregando}
            onPress={alternarSessao}
            style={({ pressed }) => [
              styles.botao,
              ativa && styles.botaoAtivo,
              (pressed || carregando) && styles.botaoDesabilitado,
            ]}
          >
            {carregando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.textoBotao}>
                {ativa ? 'Desativar HCE' : 'Ativar HCE'}
              </Text>
            )}
          </Pressable>
          {erro && <Text style={styles.erro}>{erro}</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    elevation: 2,
    padding: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  titulo: {
    color: '#1A1A1A',
    fontSize: 14,
    fontWeight: '700',
  },
  descricao: {
    color: '#555555',
    fontSize: 12,
    marginTop: 4,
  },
  botao: {
    alignItems: 'center',
    backgroundColor: '#2E7D32',
    borderRadius: 8,
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 42,
  },
  botaoAtivo: {
    backgroundColor: '#B3261E',
  },
  botaoDesabilitado: {
    opacity: 0.65,
  },
  textoBotao: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  erro: {
    color: '#B3261E',
    fontSize: 12,
    marginTop: 8,
  },
});
