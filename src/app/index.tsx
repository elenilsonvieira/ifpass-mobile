import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';

import React from 'react';
import StudentCard from '../components/StudentCard';
import HceMatriculaCard from '../components/HceMatriculaCard';
import NfcStatusCard from '../components/NfcStatusCard';
import { useAuth } from '../context/AuthContext';

export default function HomeScreen() {
  const { sair, autenticado, carregando: carregandoAutenticacao, usuario } = useAuth();

  if (!carregandoAutenticacao && !autenticado) {
    return <Redirect href="/login" />;
  }

  if (!usuario) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2E7D32" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.tituloHeader}>IFPASS</Text>
        <Pressable
          style={styles.botaoSair}
          onPress={() => void sair()}
          accessibilityRole="button"
          accessibilityLabel="Sair da conta"
        >
          <Text style={styles.botaoSairTexto}>Sair</Text>
        </Pressable>
      </View>

      <StudentCard {...usuario} />
      <NfcStatusCard />
      <HceMatriculaCard matricula={usuario.matricula} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F8',
    padding: 16,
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
    color: '#2E7D32',
  },
  botaoSair: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E5E7EB',
  },
  botaoSairTexto: {
    color: '#374151',
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});