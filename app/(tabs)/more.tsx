import { useCallback } from 'react'
import { router, type Href } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { SettingsPanel, type SettingsSection } from '@/components/settings/SettingsPanel'
import { GlassCard } from '@/components/ui/GlassCard'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { Screen } from '@/components/ui/Screen'
import { useTabInset } from '@/components/ui/tabInset'
import { radius, space, type, weight } from '@/constants/theme'
import { useSession } from '@/lib/session'
import { slugForSection } from '@/lib/settingsNavigation'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'

export default function MoreScreen() {
  const { devMode, signOut } = useSession()
  const selectSection = useCallback((value: SettingsSection | null) => {
    const slug = value ? slugForSection(value) : null
    if (slug) router.push({ pathname: '/settings/[section]', params: { section: slug } } as Href)
  }, [])
  const styles = useThemedStyles(createStyles)
  const tabInset = useTabInset()
  return (
    <Screen safeTop={false}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, tabInset]} showsHorizontalScrollIndicator={false}>
        {devMode && <GlassCard style={styles.devCard}>
          <View style={styles.devCopy}><Text style={styles.devTitle}>Dev-режим</Text><Text style={styles.devNote}>Данные не синхронизируются с сервером</Text></View>
          <LiquidButton accessibilityRole="button" onPress={() => void signOut()} style={styles.logout}><Text style={styles.logoutText}>Выйти из Dev</Text></LiquidButton>
        </GlassCard>}
        <Text accessibilityRole="header" style={styles.title}>Настройки</Text>
        <SettingsPanel section={null} onSectionChange={selectSection} />
      </ScrollView>
    </Screen>
  )
}
const createStyles = (palette: Palette) => StyleSheet.create({
  scroll: { paddingTop: space[3], gap: space[4] },
  title: { color: palette.text, fontSize: type['2xl'], lineHeight: 32, fontWeight: weight.bold, letterSpacing: -0.4, paddingHorizontal: space[2] },
  devCard: { borderRadius: radius.card, padding: space[5], gap: space[2] },
  devCopy: { gap: space[1] },
  devTitle: { color: palette.text, fontSize: type.md, fontWeight: weight.semibold },
  devNote: { color: palette.textSecondary, fontSize: type.sm },
  logout: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  logoutText: { color: palette.text, fontSize: type.md, fontWeight: weight.semibold },
})
