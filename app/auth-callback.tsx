// Возврат из OAuth по deep link cofboard://auth-callback.
//
// Основной путь нативного входа — WebBrowser.openAuthSessionAsync: он сам
// перехватывает редирект и отдаёт URL в AuthPanel. Этот экран нужен, когда
// приложение открылось по ссылке с нуля (холодный старт, Android intent).

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space, type, weight } from '@/constants/theme';
import { completeOAuthParams, oauthErrorMessage } from '@/lib/oauth';
import { useSession } from '@/lib/session';
import { useTheme } from '@/lib/theme';

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ handoff?: string; error?: string }>();
  const handoff = readParam(params.handoff);
  const error = readParam(params.error);
  const router = useRouter();
  const { applyAuth } = useSession();
  const { palette } = useTheme();
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    completeOAuthParams({ handoff, error })
      .then(async (outcome) => {
        if (!alive) return;
        if (outcome.status === 'error') {
          setMessage(oauthErrorMessage(outcome.reason));
          return;
        }
        await applyAuth(outcome.session, outcome.user);
        if (alive) router.replace('/(tabs)');
      })
      .catch(() => {
        if (alive) setMessage(oauthErrorMessage('failed'));
      });
    return () => {
      alive = false;
    };
  }, [applyAuth, error, handoff, router]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.content}>
        {message ? (
          <>
            <Text style={[styles.message, { color: palette.danger }]}>{message}</Text>
            <Pressable
              onPress={() => router.replace('/login')}
              accessibilityRole="button"
              style={styles.action}
            >
              <Text style={[styles.actionText, { color: palette.text }]}>Вернуться ко входу</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color={palette.text} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[8],
    gap: space[6],
  },
  message: {
    fontSize: type.sm,
    lineHeight: type.sm * 1.5,
    textAlign: 'center',
  },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space[4],
  },
  actionText: {
    fontSize: type.sm,
    lineHeight: type.sm * 1.5,
    fontWeight: weight.medium,
  },
});
