import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { WorkspaceMotion } from '@/components/ui/WorkspaceMotion';
import { WebAlertHost } from '@/components/forms/WebAlertHost';
import { DeviceReminderBridge } from '@/components/settings/DeviceReminderBridge';
import { AuthMotion } from '@/components/auth/AuthMotion';
import { AuthProvider } from '@/lib/session';
import { ThemeProvider as AppThemeProvider, useTheme } from '@/lib/theme';
import { WorkspaceProvider } from '@/lib/workspace';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

// Native-stack screens own the iOS edge gesture. A real pushed card uses the
// UIKit interactive pop transition, not a JS PanResponder or animated tab swap.
const nativeBackOptions = {
  presentation: 'card',
  gestureEnabled: true,
  gestureDirection: 'horizontal',
  fullScreenGestureEnabled: false,
  animation: 'default',
} as const;

function AppNavigation() {
  const { palette, resolved, accent } = useTheme();
  const path = usePathname();
  const authRoute = path === '/welcome' || path === '/login' || path === '/register' || path === '/subscription';
  const base = resolved === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: accent,
      background: palette.background,
      card: palette.surface,
      text: palette.text,
      border: palette.border,
      notification: accent,
    },
  };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      <AuthMotion visible={authRoute}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background } }}>
          <Stack.Screen name="welcome" options={{ animation: "none", gestureEnabled: false }} />
          <Stack.Screen name="login" options={{ animation: "none", gestureEnabled: false }} />
          <Stack.Screen name="register" options={{ animation: "none", gestureEnabled: false }} />
          <Stack.Screen name="profile" options={nativeBackOptions} />
          <Stack.Screen name="subscription" options={nativeBackOptions} />
          <Stack.Screen name="board/[id]" options={nativeBackOptions} />
          <Stack.Screen name="settings/[section]" options={nativeBackOptions} />
          <Stack.Screen name="(tabs)" options={{ animation: "fade", gestureEnabled: false }} />
        </Stack>
      </AuthMotion>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => {
    // Expo Go's floating Tools hit rectangle can intercept otherwise valid iOS taps.
    // SDK 58's documented DevMenu API hides only that development overlay, not the shake menu.
    if (!__DEV__ || Platform.OS !== 'ios') return;
    try {
      const menu = requireOptionalNativeModule<{ setToolsButtonVisible?: (visible: boolean) => void }>('ExpoDevMenu');
      menu?.setToolsButtonVisible?.(false);
      if (menu?.setToolsButtonVisible) console.info('[COF UI island-v10] Expo Tools disabled');
    } catch { /* Older Expo hosts may not expose the optional method. */ }
  }, []);
  return (
    <AuthProvider>
      <DeviceReminderBridge />
      <WorkspaceProvider>
        <AppThemeProvider>
          <WorkspaceMotion><AppNavigation /><WebAlertHost /></WorkspaceMotion>
        </AppThemeProvider>
      </WorkspaceProvider>
    </AuthProvider>
  );
}
