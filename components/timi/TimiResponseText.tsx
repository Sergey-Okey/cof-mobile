import { Linking, StyleSheet, Text, View, ScrollView } from 'react-native'
import { TimiRevealBlock } from './TimiRevealBlock'
import { useTheme } from '@/lib/theme'
import { radius, space, type, weight } from '@/constants/theme'
import { timiIcon } from './timiIcons'
import { colorMix } from './timiTheme'
import { Alert } from '@/lib/alert'
import { parseTimiBlocks, parseTimiInline } from '@/lib/timiTextFormat'

export function TimiResponseText({ text, revealToken }: { text: string; revealToken?:string }) {
  const { palette, accent } = useTheme()
  const renderInline = (line: string) => parseTimiInline(line).map((part, i) =>
    part.kind === 'link' ? <Text key={i} accessibilityRole="link" accessibilityLabel={part.text + ', ' + part.url}
      onPress={() => { void Linking.openURL(part.url).catch(() => Alert.alert('Не удалось открыть ссылку')) }}
      style={{ color: colorMix(palette.text, accent, 80), textDecorationLine: 'underline', fontWeight: weight.semibold }}>{part.text}</Text> : <Text key={i} style={part.kind === 'bold' ? styles.bold : part.kind === 'italic' ? styles.italic : part.kind === 'code' ? [styles.code, {backgroundColor:palette.surface2}] : undefined}>{part.text}</Text>)
  const renderBlock = (block:ReturnType<typeof parseTimiBlocks>[number],i:number) => {
      if (block.kind === 'separator') return <View key={i} style={[styles.separator, {backgroundColor: palette.uiBorder}]} />
      if (block.kind === 'code') return <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false} style={[styles.codeBox, {backgroundColor: palette.surface, borderColor: palette.uiBorder}]} showsVerticalScrollIndicator={false}><Text selectable style={[styles.code, styles.codeBody, {color: palette.text}]}>{block.lines.join('\n')}</Text></ScrollView>
      if (block.kind === 'heading') return <Text key={i} accessibilityRole="header" selectable style={[styles.heading, {color: palette.text}]}>{renderInline(block.lines[0])}</Text>
      if (block.kind === 'callout') {
        const icons = { NOTE: 'book', TIP:'zap', IMPORTANT:'target', CAUTION:'shield', SUCCESS:'check' } as const
        const Icon = timiIcon(icons[block.tone ?? 'NOTE'])
        const tint = block.tone === 'SUCCESS' ? palette.success : block.tone === 'CAUTION' ? palette.warning : block.tone === 'IMPORTANT' ? colorMix(accent, palette.text, 36) : palette.textSecondary
        return <View key={i} style={[styles.callout, {backgroundColor: colorMix(tint, palette.surface, 7), borderColor: palette.uiBorder}]}>
          <View pointerEvents="none" style={styles.calloutIcon}><Icon size={18} color={tint}/></View><View style={styles.calloutCopy}>
            <Text selectable style={[styles.calloutTitle, {color: palette.text}]}>{renderInline(block.title ?? '')}</Text>
            {block.lines.map((line,n)=><Text key={n} selectable style={[styles.copy, {color: palette.text}]}>{renderInline(line)}</Text>)}
          </View>
        </View>
      }
      if (block.kind === 'list') return <View key={i} style={styles.list}>{block.lines.map((line,n) => <View key={n} style={styles.row}><Text style={[styles.copy,styles.marker,{color:palette.textSecondary}]}>{block.start === undefined ? '•' : (block.start+n)+'.'}</Text><Text selectable style={[styles.copy, styles.line, {color:palette.text}]}>{renderInline(line)}</Text></View>)}</View>
      return <Text key={i} selectable style={[styles.copy, {color:palette.text}]}>{renderInline(block.lines.join('\n'))}</Text>
    }
  return <View style={styles.root}>
    {parseTimiBlocks(text).map((block,i)=><TimiRevealBlock key={i} token={revealToken} order={i} testID="timi-response-block">{renderBlock(block,i)}</TimiRevealBlock>)}
  </View>
}
const styles = StyleSheet.create({
  root:{gap:space[3], width:'100%', minWidth:0},
  copy:{fontSize:type.md,lineHeight:26}, heading:{fontSize:type.lg,lineHeight:26,fontWeight:weight.bold,marginTop:space[1]},
  bold:{fontWeight:weight.semibold}, italic:{fontStyle:'italic'}, code:{fontFamily:'monospace',fontSize:type.sm,lineHeight:20},
  codeBox:{borderRadius:radius.md,maxWidth:'100%',borderWidth:StyleSheet.hairlineWidth}, codeBody:{padding:space[3]},
  separator:{height:StyleSheet.hairlineWidth},
  callout:{flexDirection:'row',gap:space[2],padding:space[3],borderRadius:radius.md,borderWidth:StyleSheet.hairlineWidth},
  calloutTitle:{fontSize:type.md,lineHeight:22,fontWeight:weight.semibold}, calloutIcon:{width:space[6],alignItems:'center',flexShrink:0}, calloutCopy:{flex:1,minWidth:0,gap:space[1]}, marker:{minWidth:24,textAlign:'right',flexShrink:0}, list:{gap:space[2]}, row:{flexDirection:'row',alignItems:'flex-start',gap:space[2]},line:{flex:1,minWidth:0},
})
