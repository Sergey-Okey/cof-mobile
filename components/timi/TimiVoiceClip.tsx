import { useState, useSyncExternalStore } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Play from 'lucide-react-native/icons/play'
import Square from 'lucide-react-native/icons/square'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { getTimiVoiceClip, playingTimiVoiceClip, playTimiVoiceClip, subscribeTimiVoiceClips } from '@/lib/timiVoiceClips'
import { radius, space, type } from '@/constants/theme'

export function TimiVoiceClip({ id, disabled }: { id: string; disabled?: boolean }) {
  const { user } = useSession()
  const { palette } = useTheme()
  const clip = useSyncExternalStore(subscribeTimiVoiceClips, () => getTimiVoiceClip(user?.id, id), () => null)
  const playingId = useSyncExternalStore(subscribeTimiVoiceClips, playingTimiVoiceClip, () => null)
  const [unavailable, setUnavailable] = useState(false)
  if (!clip) return null
  const playing = playingId === id
  const seconds = Math.max(1, Math.round(clip.durationMs / 1000))
  return <View style={styles.row} testID="timi-voice-playback">
    <LiquidButton surface="plain" accessibilityRole="button"
      accessibilityLabel={playing ? 'Остановить голосовое сообщение' : 'Воспроизвести голосовое сообщение'}
      disabled={disabled && !playing} onPress={() => { void playTimiVoiceClip(user?.id, id).then(ok => setUnavailable(!ok)) }}
      testID="timi-voice-play-button" style={[styles.button, { backgroundColor: palette.surface2, borderColor: palette.textSecondary }]}>
      {playing ? <Square size={16} color={palette.text} /> : <Play size={16} color={palette.text} />}
    </LiquidButton>
    <View style={styles.copy}>
      <Text style={{ color: palette.text, fontSize: type.sm }}>Голосовое · {seconds} с</Text>
      {unavailable && <Text accessibilityLiveRegion="polite" style={{ color: palette.textSecondary, fontSize: type.xs }}>Запись недоступна сейчас</Text>}
    </View>
  </View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[1] },
  button: { width: space[11], height: space[11], borderRadius: radius.pill, borderWidth: 1, alignItems:'center', justifyContent:'center' },
  copy: { flexShrink: 1, gap: space[1] },
})