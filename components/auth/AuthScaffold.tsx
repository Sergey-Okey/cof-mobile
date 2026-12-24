import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet,
  Text, View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as WebBrowser from 'expo-web-browser'
import { BlurTargetView } from 'expo-blur'
import { useSharedValue } from 'react-native-reanimated'
import ArrowLeft from 'lucide-react-native/icons/arrow-left'
import { AuthThemeControl } from '@/components/auth/AuthThemeControl'

import { useAuthMotion } from '@/components/auth/AuthMotion'
import { AuthBrandStage } from '@/components/auth/AuthBrandStage'
import { usesNativeWaveCanvas } from '@/components/auth/AuthWaveCanvas'
import { type WaveTouch } from '@/components/auth/AuthTouchRipple'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { SwipeBack } from '@/components/ui/SwipeBack'
import { radius, space, type, weight } from '@/constants/theme'
import { API_URL } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { useSettings } from '@/lib/settings'

import { AuthContentMotion, type AuthDirection } from './AuthContentMotion'
import { AuthPressable } from './AuthPressable'

const LEGAL = [
  { label: 'Поддержка', path: '/support' },
  { label: 'Условия', path: '/terms' },
  { label: 'Конфиденциальность', path: '/privacy' },
] as const

function LegalFooter() {
  const { palette } = useTheme()
  return (
    <View style={styles.legal}>
      {LEGAL.map(({ path, label }) => (
        <AuthPressable subtle
          key={path}
          onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}${path}`)}
          accessibilityRole="link"
          style={styles.link}
        >
          <Text style={{ color: palette.textSecondary, fontSize: type.xs, fontWeight: weight.medium }}>{label}</Text>
        </AuthPressable>
      ))}
    </View>
  )
}

type AuthScaffoldProps = {
  title: string
  description?: string
  contentKey: string
  direction: AuthDirection
  onBack?: () => void
  compact?: boolean
  children: ReactNode
}

export function AuthScaffold({ title, description, contentKey, direction, onBack, compact, children }: AuthScaffoldProps) {
  const { palette, resolved, glass } = useTheme()
  const insets = useSafeAreaInsets()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [touch, setTouch] = useState<WaveTouch>()
  const scrollY = useRef(0)
  const sheetTop = useSharedValue(0)
  const sheetHeight = useSharedValue(0)
  const sheetScrollY = useSharedValue(0)
  const sheetBlur = useMemo(() => ({ top: sheetTop, height: sheetHeight, scrollY: sheetScrollY, radius: radius.xl, strength: glass.blur }), [sheetTop, sheetHeight, sheetScrollY, glass.blur])
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false))
    return () => { show.remove(); hide.remove() }
  }, [])
  const rippleAt = useCallback((x: number, y: number) => {
    setTouch((previous) => ({ sequence: (previous?.sequence ?? 0) + 1, x, y }))
  }, [])
  const [backgroundNode, setBackgroundNode] = useState<ComponentRef<typeof View> | null>(null)
  const backdropTarget = useMemo(() => ({ current: backgroundNode }), [backgroundNode])
  useEffect(() => {
    scrollY.current = 0
    sheetScrollY.set(0)
    scroll.current?.scrollTo({ y: 0, animated: false })
  }, [contentKey, sheetScrollY])
  const focused = useIsFocused()
  const { settings } = useSettings()
  const { width, height } = useAuthMotion()
  const wide = width > 900
  const dark = resolved === 'dark'
  const surface = dark ? '#fff' : palette.text
  const themeTop = Math.max(insets.top, space[3])
  const short = height > 0 && height <= 600
  const minArt = short
    ? compact ? Math.min(128, Math.max(64, height * 0.18)) : Math.min(208, Math.max(112, height * 0.29))
    : compact ? Math.min(192, Math.max(96, height * 0.22)) : Math.min(416, Math.max(144, height * 0.4))
  const screen = (
    <View style={[styles.flex, { backgroundColor: wide ? palette.background : surface }]}>
      {!wide && (
        <BlurTargetView ref={setBackgroundNode} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <AuthBrandStage ink={palette.textInverse} surface={surface} focused={focused} markCenterY={0.5} touch={touch} blur={sheetBlur} />
        </BlurTargetView>
      )}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {focused && <StatusBar style={wide === dark ? 'light' : 'dark'} />}
        <View style={styles.row}>
          {wide && (
            <View onTouchStart={({ nativeEvent }) => rippleAt(nativeEvent.locationX, nativeEvent.locationY)}
              style={[styles.wideArt, { flex: width < 1200 ? 1.5 : 1.86, backgroundColor: surface }]}>
              <AuthBrandStage ink={palette.textInverse} surface={surface} focused={focused} touch={touch} />
            </View>
          )}
          {!wide && keyboardVisible && <View pointerEvents="none" style={[styles.keyboardDock, { backgroundColor: palette.surface }]} />}
          <ScrollView
            ref={scroll}
            style={[styles.flex, !wide && keyboardVisible && styles.keyboardCorners]}
            onScroll={({ nativeEvent }) => {
              scrollY.current = nativeEvent.contentOffset.y
              sheetScrollY.set(nativeEvent.contentOffset.y)
            }}
            scrollEventThrottle={32}
            bounces={false}
            alwaysBounceVertical={false}
            alwaysBounceHorizontal={false}
            overScrollMode="never"
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          >
            {!wide && <View testID="auth-art-touch" onTouchStart={({ nativeEvent }) => rippleAt(nativeEvent.locationX, nativeEvent.locationY - scrollY.current)} style={[styles.mobileSpacer, { minHeight: Math.max(themeTop + 50, minArt) }]} />}
            <GlassSurface testID="auth-sheet" variant="auth" target={wide ? undefined : backdropTarget}
              backdropProvided={!wide && usesNativeWaveCanvas}
              onLayout={({ nativeEvent: { layout } }) => {
                sheetTop.set(layout.y)
                sheetHeight.set(layout.height)
              }}
              style={[
              wide ? styles.wideSheet : styles.sheet,
              !wide && keyboardVisible && styles.keyboardCorners,
              { paddingBottom: keyboardVisible ? space[3] : Math.max(insets.bottom, space[2]) },
            ]}>
              <AuthContentMotion
                key={contentKey}
                direction={direction}
                enabled={settings.animationsEnabled}
                style={[styles.content, wide && styles.wideContent]}
              >
                <View testID="cof-auth-header" style={[styles.header, wide && styles.wideHeader]}>
                  {onBack && (
                    <AuthPressable subtle
                      onPress={onBack}
                      accessibilityRole="button"
                      accessibilityLabel="Назад"
                      style={[styles.icon, styles.back]}
                    >
                      <ArrowLeft size={20} color={palette.textSecondary} />
                    </AuthPressable>
                  )}
                  <Text accessibilityRole="header" style={[
                    styles.title, { color: palette.text }, onBack && styles.titleInset,
                  ]}>{title}</Text>
                </View>
                {description && <Text style={[styles.description, { color: palette.textSecondary }]}>{description}</Text>}
                {children}
              </AuthContentMotion>
              <LegalFooter />
            </GlassSurface>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  )

  return (
    <View style={styles.flex} collapsable={false}>
      <SwipeBack enabled={Boolean(onBack)} onBack={onBack}>{screen}</SwipeBack>
      <AuthThemeControl background={surface} style={[styles.themeToggle, { top: themeTop, right: insets.right + space[3] }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  scroll: { flexGrow: 1 },
  keyboardDock: { position: "absolute", bottom: 0, right: 0, left: 0, height: 32 },
  keyboardCorners: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl, overflow: "hidden" },
  wideArt: { margin: space[4], borderRadius: radius.lg, overflow: 'hidden' },
  mobileSpacer: { flexGrow: 1, flexBasis: 0 },
  sheet: { overflow: 'hidden', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space[3] },
  wideSheet: { flexGrow: 1, paddingTop: space[12] },
  content: { width: '100%', maxWidth: 384, alignSelf: 'center', paddingHorizontal: space[4], gap: space[2] },
  wideContent: { flexGrow: 1, justifyContent: 'center', maxWidth: 448, paddingHorizontal: space[6], gap: space[3] },
  header: { backgroundColor: 'transparent', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  wideHeader: { marginBottom: space[2] },
  title: { fontSize: type.xl, lineHeight: 25, fontWeight: weight.semibold, textAlign: 'center' },
  titleInset: { paddingHorizontal: space[11] },
  description: { textAlign: 'center', fontSize: type.sm, lineHeight: 21 },
  icon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  themeToggle: { position: 'absolute', zIndex: 6 },
  back: { position: 'absolute', left: 0, top: 0, zIndex: 1 },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space[3], marginTop: space[3] },
  link: { minHeight: 44, justifyContent: 'flex-end', paddingBottom: space[1] },
})
