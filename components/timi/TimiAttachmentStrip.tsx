import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import Animated, { Easing, LinearTransition, ReduceMotion, useAnimatedStyle } from 'react-native-reanimated'
import ClipboardList from 'lucide-react-native/icons/clipboard-list'
import Camera from 'lucide-react-native/icons/camera'
import ClipboardPaste from 'lucide-react-native/icons/clipboard-paste'
import ListTodo from 'lucide-react-native/icons/list-todo'
import ImageIcon from 'lucide-react-native/icons/image'
import Lock from 'lucide-react-native/icons/lock'
import Paperclip from 'lucide-react-native/icons/paperclip'
import X from 'lucide-react-native/icons/x'

import { GlassSurface } from '@/components/ui/GlassSurface'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { useMotionEnabled, useTransition } from '@/components/ui/WorkspaceMotion'
import { radius, space, type } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from '@/lib/subscription'
import { alphaTint } from '@/components/ui/glassPolicy'
import { parseColor } from './timiTheme'
import type { TimiMediaCapability } from '@/lib/timiMediaUpload'
import { attachmentRowLayout, attachmentTileSlots, attachmentToolSize, attachmentTileTypography, type AttachmentTileSlot } from './timiComposerInteraction'

type Props = {
  size: number
  picker: boolean
  loading: 'file' | 'photo' | 'camera' | 'clipboard' | null
  canPickPhoto: boolean
  sending?: boolean
  mediaCapability?: TimiMediaCapability | null
  cardTitle?: string
  fileName?: string
  photoUri?: string
  photoSource?:'photo'|'camera'
  onPickFile: () => void
  onPickPhoto: () => void
  onPickCamera:()=>void
  onPaste:()=>void
  onPickTask:()=>void
  onRemoveCard: () => void
  onRemoveFile: () => void
  onRemovePhoto: () => void
}

// Open UI 1127289636: settle a square from the plus corner without
// introducing an overlay. Keep the same native view when its kind commits.
function TileEntrance({ size, order, selected, children }: { size: number; order: number; selected: boolean; children: ReactNode }) {
  const enabled = useMotionEnabled()
  const progress = useTransition(1, 0, 170)
  const commitment = useTransition(selected ? 1 : 0, selected ? 1 : 0, 180)
  const entrance = useAnimatedStyle(() => {
    const t = progress.get()
    const morph = Math.sin(Math.PI * commitment.get())
    return { transform: [
      { translateX: -Math.min(18, 7 + order * 4) * (1 - t) },
      { translateY: -6 * (1 - t) },
      { scale: (0.945 + 0.055 * t) * (1 - 0.045 * morph) },
    ] }
  })
  const layout = enabled && Platform.OS !== 'web'
    ? LinearTransition.duration(180).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System) : undefined
  return <Animated.View layout={layout} style={[{ width: size, height: size, flexShrink: 0 }, entrance]}>{children}</Animated.View>
}

// Choices and selected items share one non-wrapping strip inside the existing
// composer material. No new backing or independent blur plane.
export function TimiAttachmentStrip({
  size, picker, loading, canPickPhoto, sending=false, mediaCapability, cardTitle, fileName, photoUri,photoSource,
  onPickFile, onPickPhoto,onPickCamera,onPaste,onPickTask, onRemoveCard, onRemoveFile, onRemovePhoto,
}: Props) {
  const { palette } = useTheme()
  const [viewportWidth,setViewportWidth]=useState(0)
  const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null)
  const slots = attachmentTileSlots({ picker, file: !!fileName, photo: !!photoUri, card: !!cardTitle, photoSource })
  const tileSize=attachmentToolSize(viewportWidth,size,slots.length,space[2],picker&&!fileName&&!photoUri&&!cardTitle)
  const typography=attachmentTileTypography(tileSize)
  const {compact}=typography
  const dimensions = { width: tileSize, height: tileSize }
  const label = { color: palette.text, fontSize: tileSize<56?10:type.xs, lineHeight: 15 }
  const iconSize = compact ? 17 : 22
  const selectionIconSize = compact ? 14 : 22
  const tint = alphaTint(parseColor(palette.text), 0.42)
  const busy = loading !== null || sending
  const photoDisabled = busy || !canPickPhoto
  const photoHint = canPickPhoto ? 'Выбрать фото до 20 МБ. Для анализа отправится уменьшенная копия.'
    : NATIVE_SUBSCRIPTIONS_VISIBLE ? 'Доступно по подписке' : 'Недоступно сейчас'
  const remove = (name: string, handler: () => void) => (
    <LiquidButton accessibilityRole="button" accessibilityLabel={name}
      accessibilityHint="Убрать из вопроса, не удаляя оригинал" accessibilityState={{ disabled: busy }}
      disabled={busy} surface="plain" onPress={handler} style={styles.remove}>
      {({ pressed }) => <View pointerEvents="none" style={[
        styles.removeGlyph, compact && styles.compactRemove,
        { backgroundColor: pressed ? palette.surface3 : palette.surface2 },
      ]}>
        <X size={compact ? 11 : 14} color={busy ? palette.textMuted : palette.text} />
      </View>}
    </LiquidButton>
  )
  const row=attachmentRowLayout(viewportWidth,tileSize,slots.length,space[2])
  useEffect(()=>{if(row.centered)scrollRef.current?.scrollTo({x:0,animated:false})},[row.centered,picker])
  const tileContent=(symbol:ReactNode,copy:ReactNode,caption?:ReactNode)=>(
    <View pointerEvents="none" style={[styles.tileContent,{gap:typography.gap}]}>
      <View testID="timi-attachment-icon-slot" style={[styles.iconSlot,{height:typography.iconHeight}]}>{symbol}</View>
      <View testID="timi-attachment-label-slot" style={[styles.labelSlot,{height:typography.labelHeight}]}>{copy}{caption}</View>
    </View>
  )
  const tool=(id:string,title:string,accessibilityLabel:string,accessibilityHint:string,symbol:ReactNode,disabled:boolean,isLoading:boolean,action:()=>void,caption?:string)=>(
    <LiquidButton testID={id} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint} accessibilityState={{disabled,busy:isLoading}} disabled={disabled}
      surface="glass" tint={tint} onPress={action} style={[styles.tile,dimensions]}>
      {tileContent(isLoading?<ActivityIndicator size="small" color={palette.textSecondary}/>:symbol,
        <Text style={[styles.tileLabel,label,disabled&&!isLoading&&{color:palette.textMuted}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.85}>{title}</Text>,
        !!caption&&!compact&&<Text style={[styles.caption,{color:palette.textSecondary}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.85}>{caption}</Text>)}
    </LiquidButton>
  )
  const unavailableCaption=!canPickPhoto?(NATIVE_SUBSCRIPTIONS_VISIBLE?'Подписка':'Недоступно'):undefined
  const toolColor=busy?palette.textMuted:palette.text
  const renderTile=(slot:AttachmentTileSlot)=>{
    switch(slot.kind){
      case 'pick-file':
        return tool('timi-attachment-pick-file','Файл',loading==='file'?'Выбор файла':'Выбрать файл',mediaCapability?.available ? (mediaCapability.analysis.video ? 'Доступные файлы и видео до 300 МБ; отправка только по кнопке.' : 'Текстовые файлы до 300 МБ; отправка только по кнопке.') : 'Доступные форматы определяет сервер. Короткий текст можно приложить локально.',
          <Paperclip size={iconSize} color={toolColor}/>,busy,loading==='file',onPickFile)
      case 'pick-photo':
        return tool('timi-attachment-pick-photo','Фото',loading==='photo'?'Выбор фото':'Выбрать фото',photoHint,
          canPickPhoto?<ImageIcon size={iconSize} color={toolColor}/>:<Lock size={iconSize} color={palette.textMuted}/>,photoDisabled,loading==='photo',onPickPhoto,unavailableCaption)
      case 'pick-camera':
        return tool('timi-attachment-camera','Камера','Сделать фото',canPickPhoto?'Сделать фото до 20 МБ. Для анализа отправится уменьшенная копия.':photoHint,
          canPickPhoto?<Camera size={iconSize} color={toolColor}/>:<Lock size={iconSize} color={palette.textMuted}/>,photoDisabled,loading==='camera',onPickCamera,unavailableCaption)
      case 'pick-clipboard':
        return tool('timi-attachment-clipboard',tileSize<56?'Буфер':'Вставить','Вставить текст из буфера','Текст появится в черновике, не отправится автоматически',
          <ClipboardPaste size={iconSize} color={toolColor}/>,busy,loading==='clipboard',onPaste)
      case 'pick-task':
        return tool('timi-attachment-task','Задача','Выбрать задачу COF','Прикрепить существующую задачу из активной личной доски',
          <ListTodo size={iconSize} color={toolColor}/>,busy,false,onPickTask)
      case 'card':
        return cardTitle ? <GlassSurface variant="chrome" clearMaterial tintColor={tint} style={[styles.tile,dimensions]} testID="timi-selected-card">
          {tileContent(<ClipboardList size={selectionIconSize} color={palette.textSecondary}/>,
            <Text style={[styles.tileLabel,label]} numberOfLines={compact?1:2} ellipsizeMode="tail" accessibilityLabel={'Выбранная задача: '+cardTitle}>{cardTitle}</Text>)}
          {remove('Убрать задачу «'+cardTitle+'» из ввода',onRemoveCard)}
        </GlassSurface>:null
      case 'photo':
        return photoUri ? <GlassSurface variant="chrome" clearMaterial tintColor={tint} testID="timi-photo-preview" style={[styles.tile,dimensions]}>
          <Image source={{uri:photoUri}} accessibilityLabel="Выбранное фото" style={styles.photo} resizeMode="cover"/>
          {remove('Убрать фото',onRemovePhoto)}
        </GlassSurface>:null
      case 'file':
        return fileName ? <GlassSurface variant="chrome" clearMaterial tintColor={tint} testID="timi-attachment-selected" style={[styles.tile,dimensions]}>
          {tileContent(<Paperclip size={selectionIconSize} color={palette.text}/>,
            <Text style={[styles.tileLabel,label]} numberOfLines={compact?1:2} ellipsizeMode="middle" accessibilityLabel={'Выбранный файл: '+fileName}>{fileName}</Text>)}
          {remove('Убрать файл «'+fileName+'»',onRemoveFile)}
        </GlassSurface>:null
    }
  }
  return (
    <ScrollView horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled" ref={scrollRef}
      onLayout={({nativeEvent})=>setViewportWidth(nativeEvent.layout.width)}
      showsHorizontalScrollIndicator={false} testID={picker ? 'timi-attachment-tray' : 'timi-attachments-row'}
      style={styles.strip} contentContainerStyle={[styles.items,row.centered&&{minWidth:viewportWidth,justifyContent:'center'}]} showsVerticalScrollIndicator={false}>
      {slots.map((slot, order) => <TileEntrance key={slot.key} size={tileSize} order={order} selected={!slot.kind.startsWith('pick-')}>
        {renderTile(slot)}
      </TileEntrance>)}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0 },
  items: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: space[2], paddingVertical: space[1] },
  tile: { borderRadius: radius.md, flexShrink: 0, alignItems: 'center', justifyContent: 'center', padding: space[1], gap: 2 },
  tileContent:{alignItems:'center',justifyContent:'center',width:'100%'},
  iconSlot:{alignItems:'center',justifyContent:'center',width:'100%'},
  labelSlot:{alignItems:'center',justifyContent:'flex-start',width:'100%'},
  tileLabel: { textAlign: 'center', width: '100%', fontWeight: '500' },
  caption: { textAlign: 'center', width: '100%', fontSize: type.xs, lineHeight:15 },
  // 44 pt target, independent of the visible glyph, contained inside the cell.
  remove: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'flex-start', padding: 3 },
  removeGlyph: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  compactRemove: { width: 16, height: 16 },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', borderRadius: radius.md },
})
