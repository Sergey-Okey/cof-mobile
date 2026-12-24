import { Redirect } from 'expo-router'
import type { ReactNode } from 'react'
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { AuthButton } from '@/components/auth/AuthButton'
import { radius, space, type, weight } from '@/constants/theme'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'

export function WorkspaceGate({ children }: { children: ReactNode }) {
  const { user, devMode, loading, restoreFailed, retryRestore, signOut } = useSession()
  const workspace = useWorkspace()
  const { palette, accent } = useTheme()

  if (!loading && !restoreFailed && !user && !devMode) return <Redirect href="/welcome" />
  if ((user || devMode) && workspace.data) return children

  const failed = restoreFailed || (user && !workspace.loading && workspace.error)
  const retry = restoreFailed ? retryRestore : workspace.refresh
  const progress = devMode ? 'Открываем Dev…' : user ? 'Загружаем задачи…' : 'Проверяем вход…'

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.center} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={styles.content}>
          <Image source={require('@/assets/images/logo-cof.png')} style={styles.logo} />
          {failed ? (
            <>
              <Text accessibilityRole="alert" style={[styles.title, { color: palette.text }]}>
                {restoreFailed ? 'Не удалось проверить вход' : 'Не удалось загрузить задачи'}
              </Text>
              <Text style={[styles.description, { color: palette.textSecondary }]}>
                Проверьте подключение к интернету и попробуйте ещё раз.
              </Text>
              <View style={styles.actions}>
                <AuthButton label="Повторить" onPress={() => void retry()} />
                <AuthButton label="Выйти из аккаунта" variant="secondary" onPress={() => void signOut()} />
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.description, { color: palette.textSecondary }]}>{progress}</Text>
              <ActivityIndicator color={accent} />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: space[6] },
  content: { width: '100%', maxWidth: 360, gap: space[4] },
  logo: { width: 56, height: 56, borderRadius: radius.sm, alignSelf: 'center' },
  title: { fontSize: type['2xl'], fontWeight: weight.bold, textAlign: 'center' },
  description: { fontSize: type.md, lineHeight: 24, textAlign: 'center' },
  actions: { gap: space[3], marginTop: space[4] },
})
