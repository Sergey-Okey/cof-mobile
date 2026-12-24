import { useState, type ComponentRef, type Ref } from 'react'
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'
import Eye from 'lucide-react-native/icons/eye'
import EyeOff from 'lucide-react-native/icons/eye-off'

import { AUTH_CONTROL_HEIGHT } from './authMetrics'

import { radius, space, type } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

type AuthTextFieldProps = Omit<TextInputProps, 'style'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>
  label: string
  error?: string
  hint?: string
  secret?: boolean
}

export function AuthTextField({ ref, label, error, hint, secret, ...props }: AuthTextFieldProps) {
  const { palette } = useTheme()
  const [focused, setFocused] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const borderColor = error ? palette.danger : focused ? palette.accent : palette.uiBorder

  return (
    <View style={styles.root}>
      <View style={[styles.field, { backgroundColor: palette.surface, borderColor }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          placeholder={label}
          placeholderTextColor={palette.textSecondary}
          secureTextEntry={secret && !revealed}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          selectionColor={palette.accent}
          style={[styles.input, { color: palette.text }, secret && styles.secret]}
          {...props}
        />
        {secret && (
          <Pressable
            onPress={() => setRevealed((value) => !value)}
            style={styles.eye}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Скрыть пароль' : 'Показать пароль'}
          >
            {revealed ? <EyeOff size={20} color={palette.textSecondary} /> : <Eye size={20} color={palette.textSecondary} />}
          </Pressable>
        )}
      </View>
      {error || hint ? (
        <Text accessibilityLiveRegion="polite" style={[styles.message, { color: error ? palette.danger : palette.textSecondary }]}>
          {error || hint}
        </Text>
      ) : null}
    </View>
  )
}

const FIELD_BORDER = 1.5

const styles = StyleSheet.create({
  root: { gap: space[1] },
  field: { minHeight: AUTH_CONTROL_HEIGHT, borderRadius: radius.md, borderWidth: FIELD_BORDER, justifyContent: 'center' },
  input: { minHeight: AUTH_CONTROL_HEIGHT - FIELD_BORDER * 2, paddingHorizontal: space[4], paddingVertical: space[3], fontSize: type.lg },
  secret: { paddingRight: 52 },
  eye: { position: 'absolute', right: 4, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  message: { fontSize: type.xs, lineHeight: 18, paddingHorizontal: space[1] },
})
