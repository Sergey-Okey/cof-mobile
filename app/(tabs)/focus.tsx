import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Screen } from '@/components/ui/Screen'
import { colors, radius, space, type, weight } from '@/constants/theme'

const options = [15, 25, 50]

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export default function FocusScreen() {
  const [minutes, setMinutes] = useState(25)
  const [left, setLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  const [sessions, setSessions] = useState(0)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setLeft((current) => {
        if (current <= 1) {
          setRunning(false)
          setSessions((count) => count + 1)
          return 0
        }
        return current - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running])

  const pick = (value: number) => {
    setRunning(false)
    setMinutes(value)
    setLeft(value * 60)
  }

  return (
    <Screen>
      <View style={styles.page}>
        <Text style={styles.eyebrow}>ФОКУС</Text>
        <Text style={styles.title}>Сессия</Text>
        <Text style={styles.subtitle}>
          {sessions === 0 ? 'Один заход без переключений' : `Закрыто сессий: ${sessions}`}
        </Text>
        <View style={styles.clock}>
          <Text style={styles.time}>
            {pad(Math.floor(left / 60))}:{pad(left % 60)}
          </Text>
        </View>
        <View style={styles.options}>
          {options.map((value) => (
            <Pressable key={value} onPress={() => pick(value)} style={[styles.chip, minutes === value && styles.chipOn]}>
              <Text style={[styles.chipText, minutes === value && styles.chipTextOn]}>{value} мин</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => {
            if (left === 0) pick(minutes)
            setRunning((value) => (left === 0 ? true : !value))
          }}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{running ? 'Пауза' : left === 0 ? 'Ещё раз' : 'Старт'}</Text>
        </Pressable>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingTop: space[4], gap: space[3] },
  eyebrow: { color: colors.textSecondary, fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 1.2 },
  title: { color: colors.text, fontSize: type['3xl'], fontWeight: weight.bold, letterSpacing: -0.8 },
  subtitle: { color: colors.textSecondary, fontSize: type.sm },
  clock: {
    marginTop: space[6],
    alignSelf: 'center',
    width: 220,
    height: 220,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: { color: colors.text, fontSize: 56, fontWeight: weight.bold, letterSpacing: -1 },
  options: { flexDirection: 'row', justifyContent: 'center', gap: space[2], marginTop: space[4] },
  chip: {
    minHeight: space[11],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontSize: type.sm, fontWeight: weight.semibold },
  chipTextOn: { color: colors.textInverse },
  button: {
    marginTop: space[3],
    minHeight: space[12],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: colors.textInverse, fontSize: type.md, fontWeight: weight.bold },
})
