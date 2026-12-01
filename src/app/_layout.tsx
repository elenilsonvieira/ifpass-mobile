import React from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AuthProvider, useAuth } from '@/context/AuthContext';

SplashScreen.preventAutoHideAsync();
import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <LayoutContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

function LayoutContent() {
  const { autenticado, carregando } = useAuth();

  if (carregando) {
    return <AnimatedSplashOverlay />;
  }

  return autenticado ? (
    <>
      <AnimatedSplashOverlay />
      <AppTabs />
    </>
  ) : (
    <Slot />
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="carteirinha" />
    </Stack>
  );
}
