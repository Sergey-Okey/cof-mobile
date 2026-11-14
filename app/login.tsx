import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/lib/session';
import { colors, leading, radius, space, type, weight } from '@/constants/theme';

export default function LoginScreen() {
  const { user, signIn } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) return <Redirect href="/(tabs)" />;

  const submit = async () => {
    if (!email.trim() || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось войти');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.mark} />
            <Text style={styles.brandText}>COF Board</Text>
          </View>

          <View style={styles.hero}>
            <Text style={styles.title}>Вход</Text>
            <Text style={styles.subtitle}>
              Войдите тем же аккаунтом, что и на сайте — задачи, доски и Тими будут рядом.
            </Text>
          </View>

          <View style={styles.form}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={styles.input}
              textContentType="emailAddress"
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Пароль"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoComplete="password"
              style={styles.input}
              textContentType="password"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Pressable
              onPress={submit}
              disabled={busy}
              style={[styles.button, busy && styles.buttonBusy]}
            >
              {busy ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <Text style={styles.buttonText}>Войти</Text>
              )}
            </Pressable>
          </View>

          <Text style={styles.hint}>Нет аккаунта? Создайте его на cof-board.com</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: space[6],
    justifyContent: 'center',
    gap: space[7],
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  mark: {
    width: space[8],
    height: space[8],
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
  },
  brandText: {
    color: colors.text,
    fontSize: type.lg,
    fontWeight: weight.bold,
    letterSpacing: -0.3,
  },
  hero: {
    gap: space[2],
  },
  title: {
    color: colors.text,
    fontSize: type['3xl'],
    fontWeight: weight.bold,
    letterSpacing: -1,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: type.sm,
    lineHeight: type.sm * leading.normal,
  },
  form: {
    gap: space[3],
  },
  input: {
    minHeight: space[12],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
    paddingHorizontal: space[4],
    color: colors.text,
    fontSize: type.md,
  },
  error: {
    color: colors.danger,
    fontSize: type.sm,
  },
  button: {
    minHeight: space[12],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space[1],
  },
  buttonBusy: {
    opacity: 0.7,
  },
  buttonText: {
    color: colors.textInverse,
    fontSize: type.md,
    fontWeight: weight.bold,
  },
  hint: {
    color: colors.textMuted,
    fontSize: type.sm,
    textAlign: 'center',
  },
});
