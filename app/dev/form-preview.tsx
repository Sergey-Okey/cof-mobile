import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { TaskForm, type NewTagData, type TaskFormData } from '@/components/tasks/TaskForm'
import { Screen } from '@/components/ui/Screen'
import { radius, space, type, weight } from '@/constants/theme'
import type { Tag } from '@/lib/types'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'

const tags: Tag[] = [
  { id: 't1', name: 'Работа', color: '#4caf7f', branchId: '', order: 0 },
  { id: 't2', name: 'Здоровье', color: '#5b9bd5', branchId: '', order: 1 },
]

export default function FormPreview() {
  const styles = useThemedStyles(createStyles)
  const [open, setOpen] = useState(true)
  return (
    <Screen safeTop={false}>
      <View style={styles.page}>
        <Text style={styles.eyebrow}>ПРОВЕРКА</Text>
        <Text style={styles.title}>Форма задачи</Text>
        <Pressable style={styles.button} onPress={() => setOpen(true)}>
          <Text style={styles.buttonText}>Открыть форму</Text>
        </Pressable>
      </View>
      <TaskForm
        visible={open}
        defaultType="TASK_DAY"
        allTags={tags}
        onClose={() => setOpen(false)}
        onSave={(data: TaskFormData) => {
          console.log(data)
          setOpen(false)
        }}
        onCreateTag={(_data: NewTagData) => null}
      />
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    page: { flex: 1, paddingTop: space[3], gap: space[3] },
    eyebrow: { color: palette.textMuted, fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 1.6 },
    title: { color: palette.text, fontSize: 34, fontWeight: weight.bold, letterSpacing: -0.8 },
    button: {
      alignSelf: 'flex-start',
      paddingHorizontal: space[5],
      minHeight: 48,
      borderRadius: radius.pill,
      backgroundColor: palette.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: palette.background, fontSize: type.sm, fontWeight: weight.semibold },
  })
