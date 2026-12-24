import { useEffect, useRef, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import Check from 'lucide-react-native/icons/check'
import Copy from 'lucide-react-native/icons/copy'
import Pencil from 'lucide-react-native/icons/pencil'
import RotateCcw from 'lucide-react-native/icons/rotate-ccw'
import X from 'lucide-react-native/icons/x'

import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type } from '@/constants/theme'
import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'
import type { TimiMessage as Message, TimiWidgetActionKind } from '@/lib/timi'
import { TimiAvatar } from './TimiAvatar'
import { TimiWidget } from './TimiWidget'
import { TimiVoiceClip } from './TimiVoiceClip'
import { colorMix } from './timiTheme'
import { TimiResponseText } from './TimiResponseText'
import { TimiRevealBlock } from './TimiRevealBlock'
import { timiReportSummary } from './timiReplyPresentation'
import { TimiNamedIcon } from './timiIcons'
import type { TimiProgress } from '@/lib/timiPresentation'

const ACTION_HIT_SLOP = { top: 0, bottom: 0, left: 0, right: 0 }

type Props = {
  message: Message
  disabled?: boolean
  hideWidget?: boolean
  latest?: boolean
  onEdit?: (id: string, text: string) => void
  onRegenerate?: (id: string) => void
  regenerating?: boolean
  progress?: TimiProgress
  onRetry?: () => void
  regenerationError?: string
  onCancelQueued?: (id: string) => void
  revealToken?:string
  onCopyFeedback?:()=>void
  onWidgetAction?: (index: number, action: TimiWidgetActionKind) => Promise<boolean> | void
}

export function TimiMessage({ message, disabled, hideWidget, latest, onEdit, onRegenerate, regenerating, progress, onRetry, regenerationError, onCancelQueued, onWidgetAction, revealToken, onCopyFeedback }: Props) {
  const { palette, accent, resolved } = useTheme()
  const { settings } = useSettings()
  const agent = message.role === 'agent'
  const entrance = useSharedValue(!agent && latest && settings.animationsEnabled ? 0 : 1)
  useEffect(() => {
    entrance.set(withTiming(1, { duration: settings.animationsEnabled ? 235 : 0, reduceMotion: ReduceMotion.System }))
  }, [entrance, settings.animationsEnabled])
  const entranceStyle = useAnimatedStyle(() => ({ opacity: Platform.OS === 'ios' ? 1 : entrance.get(), transform: [{ translateY: (1 - entrance.get()) * 7 }] }))
  const report=timiReportSummary(message.actions??[])
  const canCopy = !!message.text.trim()
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyVersion = useRef(0)
  useEffect(() => () => {
    copyVersion.current += 1
    if (copyTimer.current) clearTimeout(copyTimer.current)
  }, [message.text])
  const copyMessage = async () => {
    const version = ++copyVersion.current
    setCopyState('idle')
    if (copyTimer.current) clearTimeout(copyTimer.current)
    const copied = await Clipboard.setStringAsync(message.text).catch(() => false)
    if (version !== copyVersion.current) return
    setCopyState(copied ? 'copied' : 'error')
    if(copied)onCopyFeedback?.()
    copyTimer.current = setTimeout(() => setCopyState('idle'), 1600)
  }
  return (
    <Animated.View testID={agent ? 'timi-agent-message' : 'timi-user-message'}
      style={[styles.row, !agent && styles.userRow, entranceStyle]}>
      {agent && <View testID="timi-message-avatar" style={styles.avatar}>
          <TimiAvatar size={24} spin={!!regenerating} thinking={regenerating} />
        </View>}
      <View style={[styles.stack, agent ? styles.agent : styles.user]}>
        {(!!message.text || regenerating) && (
          <View style={[styles.bubble, agent ? styles.agentBubble : styles.userBubble, {
            backgroundColor: agent ? 'transparent' : colorMix(accent, palette.surface, resolved === 'dark' ? 12 : 9),
            borderColor: agent ? 'transparent' : colorMix(accent, palette.surface3, resolved === 'dark' ? 22 : 14),
          }]}>
            {!agent && message.voice && <TimiVoiceClip id={message.id} disabled={disabled}/>}
            {regenerating ? <View testID="timi-regenerating-in-place" style={styles.progressRow}>
              <TimiNamedIcon name={progress?.icon ?? 'brain'} size={16} color={palette.textSecondary}/>
              <Text accessibilityLiveRegion="polite" style={[styles.copy, styles.progressText, {color:palette.textSecondary}]}>{progress?.label || 'Обновляю ответ…'}</Text>
            </View> : agent && !message.failed ? <TimiResponseText text={message.text} revealToken={revealToken}/> :
              <Text selectable accessibilityRole={message.failed ? 'alert' : undefined} style={[styles.copy,{color:message.failed ? palette.danger : palette.text}]}>{message.text}</Text>}
          </View>
        )}

        {!regenerating && message.planWidget && <TimiRevealBlock token={revealToken} order={5} material><TimiWidget widget={message.planWidget}/></TimiRevealBlock>}
        {!regenerating && message.widget && !hideWidget && <TimiRevealBlock token={revealToken} order={5} material><TimiWidget widget={message.widget} onAction={onWidgetAction} /></TimiRevealBlock>}
        {!regenerating && !latest && !!message.question && !message.text.includes(message.question) && <Text style={[styles.copy,{color:palette.text}]}>{message.question}</Text>}
        {!regenerating && !!message.actions?.length && <View testID="timi-action-report" style={[styles.report,{borderColor:colorMix(report.warnings ? palette.warning : palette.success, palette.uiBorder, 30)}]}>
          <Text accessibilityRole="header" style={[styles.reportTitle,{color:palette.text}]}>{report.state==='partial' ? 'Изменения внесены частично' : report.state==='confirmed' ? 'Изменения внесены' : 'Изменения не внесены'}</Text>
          <Text testID="timi-action-report-summary" style={[styles.meta,{color:palette.textSecondary}]}>{[report.confirmed?'Подтверждено: '+report.confirmed:'',report.warnings?'Предупреждения: '+report.warnings:''].filter(Boolean).join(' · ')}</Text>
          {message.actions.map((action,index)=><TimiRevealBlock key={action.id} token={revealToken} order={index+3} style={styles.reportRow}>
            <View pointerEvents="none" style={styles.reportIcon}><TimiNamedIcon name={action.kind === 'warn' ? 'shield' : 'check'} size={16} color={action.kind==='warn'?palette.warning:palette.success}/></View>
            <Text accessibilityRole={action.kind==='warn'?'alert':undefined} style={[styles.reportLine,{color:palette.text}]}>{action.text}</Text>
          </TimiRevealBlock>)}
          {message.actions.some(action=>action.boardChange && action.kind!=='warn') && <Text style={[styles.meta,{color:palette.textSecondary}]}>Откройте доску на компьютере, чтобы увидеть изменения.</Text>}
        </View>}

        {!regenerating && (message.queued || canCopy || (!agent && !!onEdit) || !!onRegenerate || !!onRetry) && (
          <View style={[styles.tools, !agent && styles.userTools]}>
            {message.queued ? (
              <>
                <Text style={[styles.meta, { color: palette.textSecondary }]}>В очереди</Text>
                <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Убрать из очереди"
                  onPress={() => onCancelQueued?.(message.id)} hitSlop={ACTION_HIT_SLOP} style={styles.tool}>
                  <X size={15} color={palette.textSecondary} />
                </LiquidButton>
              </>
            ) : (
              <>
                {!agent && onEdit && <LiquidButton surface="plain" accessibilityRole="button"
                  accessibilityLabel="Изменить сообщение" disabled={disabled} hitSlop={ACTION_HIT_SLOP}
                  onPress={() => onEdit(message.id, message.text)} style={({ pressed }) => [styles.tool, (disabled || pressed) && styles.inactive]}>
                  <Pencil size={14} color={palette.textSecondary} />
                </LiquidButton>}
                {canCopy && !regenerating && <LiquidButton surface="plain" accessibilityRole="button"
                  accessibilityLabel={copyState === 'copied' ? 'Скопировано' : 'Скопировать сообщение'}
                  hitSlop={ACTION_HIT_SLOP} onPress={() => void copyMessage()}
                  style={({ pressed }) => [styles.tool, pressed && styles.inactive]}>
                  {copyState === 'copied' ? <Check size={16} color={palette.text} /> : <Copy size={15} color={palette.textSecondary} />}
                </LiquidButton>}
                {(onRegenerate || onRetry) && <LiquidButton surface="plain" accessibilityRole="button"
                  accessibilityLabel={onRetry ? 'Повторить запрос' : 'Обновить ответ Тими'} disabled={disabled}
                  hitSlop={ACTION_HIT_SLOP} onPress={() => onRetry ? onRetry() : onRegenerate?.(message.id)}
                  style={({ pressed }) => [styles.tool, (disabled || pressed) && styles.inactive]}>
                  <RotateCcw size={15} color={palette.textSecondary} />
                </LiquidButton>}
              </>
            )}
          </View>
        )}
        {!!regenerationError && <Text accessibilityRole="alert" style={[styles.meta, { color: palette.danger }]}>{regenerationError}</Text>}
        {copyState === 'error' && <Text accessibilityRole="alert" style={[styles.meta, { color: palette.danger }]}>Не удалось скопировать</Text>}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  userRow: { justifyContent: 'flex-end' },
  avatar: { width: 24, height: 24, flexShrink: 0, marginLeft: 0, marginBottom: 2, alignItems: 'center', justifyContent: 'center' },
  stack: { gap: space[1], minWidth: 0 },
  agent: { flex: 1, minWidth: 0, gap: space[2] },
  user: { maxWidth: '86%', flexShrink: 1, alignItems: 'flex-end' },
  bubble: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space[3], paddingVertical: 11, borderRadius: radius.lg },
  agentBubble: { borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
  progressRow: {flexDirection:'row',alignItems:'center',gap:space[2]},
  progressText:{flex:1,minWidth:0},
  report:{borderRadius:radius.md,borderWidth:StyleSheet.hairlineWidth,padding:space[3],gap:space[2]},
  reportRow:{flexDirection:'row',alignItems:'flex-start',gap:space[2]},
  reportIcon:{width:20,height:20,alignItems:'center',justifyContent:'center',flexShrink:0},
  reportTitle:{fontSize:type.md,fontWeight:'600'},
  reportLine:{flex:1,minWidth:0,fontSize:type.sm,lineHeight:22},
  userBubble: { borderBottomRightRadius: space[1] },
  copy: { fontSize: type.md, lineHeight: 23 },
  meta: { fontSize: type.xs, lineHeight: 18 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  userTools: { justifyContent: 'flex-end' },
  tool: { width: space[11], height: space[11], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  inactive: { opacity: 0.72 },
})
