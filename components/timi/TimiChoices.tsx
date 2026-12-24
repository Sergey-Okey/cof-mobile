import { useRef, useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ui/ActionButton'
import { space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import type { TimiOption } from '@/lib/timi'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import { resolveNativeChoiceIcons } from '@/lib/timiWidgetLayout'
import { TimiWidgetSurface } from './TimiWidgetSurface'
import { timiIcon } from './timiIcons'
import { colorMix } from './timiTheme'

export function TimiChoices({ question, options, onChoose, disabled }: {
  question: string
  options: TimiOption[]
  onChoose: (label: string) => void
  disabled?: boolean
}) {
  const { palette, accent, resolved } = useTheme()
  const styles = useThemedStyles(createStyles)
  const icons = resolveNativeChoiceIcons(options)
  // Open UI 1898572494: the row remains the same anchor from press to
  // commit; don't show a success checkmark before the request is accepted.
  const blockTap = useRef(false)
  const release = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (release.current) clearTimeout(release.current) }, [])
  const choose = (label: string) => {
    if (disabled || blockTap.current) return
    blockTap.current = true
    release.current = setTimeout(() => { blockTap.current = false }, 450)
    onChoose(label)
  }
  return (
    <TimiWidgetSurface testID="timi-choices" embedded style={styles.wrap}>
      <View style={styles.head}>
        {!!question && <Text accessibilityRole="header" testID="timi-choices-title" style={styles.question}>{question}</Text>}
        <Text style={styles.hint}>Выберите вариант или напишите свой</Text>
      </View>
      {options.map((option, index) => {
        const id = icons[index]
        const Icon = timiIcon(id)
        const tint = ['check','leaf','trophy'].includes(id) ? palette.success
          : ['clock','flame','zap','wallet','star'].includes(id) ? palette.warning
          : ['search','book','chart','map','calendar'].includes(id) ? (resolved === 'dark' ? '#85b3ff' : '#275b9b')
          : ['brain','layers','rocket','target'].includes(id) ? (resolved === 'dark' ? '#bcb1f8' : '#6547a9')
          : colorMix(accent, palette.text, 35)
        return (
          <ActionButton key={`${index}-${option.label}`} label={option.label} variant="secondary" testID={`timi-choice-${index}`}
            disabled={disabled} onPress={() => choose(option.label)} icon={<Icon size={20} color={disabled ? palette.textMuted : tint} />} />
        )
      })}
    </TimiWidgetSurface>
  )
}

const createStyles = (palette: Palette) => StyleSheet.create({
  wrap: { gap: space[2], paddingVertical: space[2], paddingHorizontal: space[1] },
  head: { gap: space[1], paddingHorizontal: space[2], paddingBottom: space[1] },
  question: { color: palette.text, textAlign: 'left', fontSize: type.md, fontWeight: weight.semibold, lineHeight: type.md * 1.4 },
  hint: { color: palette.textSecondary, fontSize: type.xs, lineHeight: type.xs * 1.5 },
})
