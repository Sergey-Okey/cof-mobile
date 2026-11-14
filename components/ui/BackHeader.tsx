import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left.mjs'

import { colors, space, type, weight } from '@/constants/theme'

export function BackHeader({ title }: { title: string }) {
  const router = useRouter()
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Назад"
        onPress={() => router.back()}
        style={styles.back}
      >
        <ChevronLeft size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.title}>{title}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  back: {
    width: space[11],
    height: space[11],
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: type.xl,
    fontWeight: weight.bold,
  },
})
