import { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Check from 'lucide-react-native/icons/check'

import { AuthPressable } from './AuthPressable'

import { inkFor } from '@/components/timi/timiTheme'
import { radius, space, type } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

type AuthCheckboxProps = {
  value: boolean
  onChange: (next: boolean) => void
  invalid?: boolean
  disabled?: boolean
  children: ReactNode
}

// Квадратный чекбокс согласия: бокс 24 (radius.xs) — знак согласия с документами,
// акцентная заливка при выборе.
export function AuthCheckbox({ value, onChange, invalid, disabled, children }: AuthCheckboxProps) {
  const { palette } = useTheme()
  const accent = palette.accent

  return (
    <View style={styles.row}>
      <AuthPressable subtle
        onPress={() => onChange(!value)}
        disabled={disabled}
        style={styles.checkTarget}
        hitSlop={6}
        accessibilityRole="checkbox"
        accessibilityLabel="Принимаю условия использования и политику конфиденциальности"
        accessibilityState={{ checked: value, disabled }}
      >
      <View
        style={[
          styles.box,
          {
            borderColor: value ? accent : invalid ? palette.danger : palette.textSecondary,
            backgroundColor: value ? accent : 'transparent',
          },
        ]}
      >
        {value ? <Check size={15} color={inkFor(accent)} strokeWidth={3} /> : null}
        </View>
      </AuthPressable>
      <Text style={[styles.label, { color: palette.textSecondary }]}>{children}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
    minHeight: 44,
    paddingVertical: space[1],
  },
  checkTarget: { flexShrink: 0, width: 24, minHeight: 44, alignItems: 'center', justifyContent: 'flex-start' },
  box: {
    width: 20,
    height: 20,
    flexGrow: 0,
    flexShrink: 0,
    borderWidth: 1.5,
    borderRadius: radius.xs / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  label: {
    flex: 1,
    fontSize: type.sm,
    lineHeight: 21,
  },
})
