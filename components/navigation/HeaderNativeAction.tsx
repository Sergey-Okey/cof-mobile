import type { ReactNode } from 'react'
import { Pressable, View, type ColorValue } from 'react-native'

export type HeaderNativeActionProps = { testID: string; label: string; size: number; backgroundColor?: ColorValue; onPress: () => void; children: ReactNode }
export function HeaderNativeAction({ testID, label, size, backgroundColor, onPress, children }: HeaderNativeActionProps) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={() => { if (__DEV__) console.info('[COF UI island-v10] action', testID); onPress() }}
    style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor, opacity: pressed ? .65 : 1 })}>
    <View pointerEvents="none">{children}</View>
  </Pressable>
}
