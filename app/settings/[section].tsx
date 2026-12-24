import { useCallback } from 'react'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { WorkspaceGate } from '@/components/auth/WorkspaceGate'
import { SettingsPanel } from '@/components/settings/SettingsPanel'
import { Screen } from '@/components/ui/Screen'
import { space } from '@/constants/theme'
import { sectionForSlug } from '@/lib/settingsNavigation'

export default function SettingsDetailScreen() {
  const params = useLocalSearchParams<{ section: string }>()
  const section = sectionForSlug(params.section)
  const router = useRouter()
  const { bottom } = useSafeAreaInsets()
  const close = useCallback(() => {
    if (router.canGoBack()) router.back()
    else router.replace('/(tabs)/more')
  }, [router])

  if (!section) return <Redirect href="/(tabs)/more" />

  return (
    <WorkspaceGate>
      <Screen swipeBack>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + space[5] }]} showsHorizontalScrollIndicator={false}>
          <SettingsPanel section={section} onSectionChange={close} />
        </ScrollView>
      </Screen>
    </WorkspaceGate>
  )
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2], gap: space[4] },
})