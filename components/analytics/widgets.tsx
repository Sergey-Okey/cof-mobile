import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { Fragment as ReactFragment, type ComponentRef, useRef, useState } from 'react'
import { AccessibilityInfo, findNodeHandle, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Svg, { Circle, Line, Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg'
import { colorMix } from '@/components/timi/timiTheme'
import { plural } from '@/lib/product'
import { activityTicks, activeProgressTicks, habitGridColumns, habitIconForTitle, heatLevel, heatmapRows, leaderBarCount } from './layout'

import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useTransition } from '@/components/ui/WorkspaceMotion'
import { directionDetail, type DirectionDetail } from './directionDetails'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import ChevronUp from 'lucide-react-native/icons/chevron-up'
import { GlassCard } from '@/components/ui/GlassCard'
import Minus from 'lucide-react-native/icons/minus'
import Dumbbell from 'lucide-react-native/icons/dumbbell'
import Brain from 'lucide-react-native/icons/brain'
import BookOpen from 'lucide-react-native/icons/book-open'
import Droplet from 'lucide-react-native/icons/droplet'
import Phone from 'lucide-react-native/icons/phone'
import Moon from 'lucide-react-native/icons/moon'
import Heart from 'lucide-react-native/icons/heart'
import Footprints from 'lucide-react-native/icons/footprints'
import WalletCards from 'lucide-react-native/icons/wallet-cards'
import Bed from 'lucide-react-native/icons/bed'
import Utensils from 'lucide-react-native/icons/utensils'
import Coffee from 'lucide-react-native/icons/coffee'
import Briefcase from 'lucide-react-native/icons/briefcase'
import Code from 'lucide-react-native/icons/code'
import Target from 'lucide-react-native/icons/target'
import Zap from 'lucide-react-native/icons/zap'
import Crown from 'lucide-react-native/icons/crown'
import Flame from 'lucide-react-native/icons/flame'
import { radius, space, type, weight } from '@/constants/theme'
import type { AnalyticsModel, ActivityDayPoint, FocusMetric } from '@/lib/analytics'
import { useTheme } from '@/lib/theme'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'

const CHART_FONT = Platform.OS === 'web' ? 'system-ui, sans-serif' : Platform.OS === 'ios' ? 'System' : 'sans-serif'

type Icon = React.ComponentType<{ size?: number; color?: string }>
export function Widget({ order, title, subtitle, aside, asideTone, icon: Icon, tone, onHide, onMoveUp, onMoveDown, children }: {
  order: number; title: string; subtitle?: string; aside?: string; asideTone?: string; icon: Icon; tone?: string; onHide?: () => void
  onMoveUp?: () => void; onMoveDown?: () => void; children: React.ReactNode
}) {
  const { palette,accent,resolved } = useTheme()
  const widgetTone=tone??accent
  const { width } = useWindowDimensions()
  const s = useThemedStyles(createStyles)
  return <GlassCard order={order} style={[s.widget, {backgroundColor:colorMix(widgetTone,palette.surface,resolved==='dark'?9:7)}, width > 420 && s.widgetWide]}>
    <View style={s.widgetHead}>
      <View style={[s.icon,{backgroundColor:colorMix(widgetTone,palette.surface,18)}]}><Icon size={19} color={widgetTone}/></View>
      <View style={s.widgetCopy} accessible={!!(onMoveUp||onMoveDown)} accessibilityActions={[...(onMoveUp?[{name:'moveUp',label:'Выше'}]:[]),...(onMoveDown?[{name:'moveDown',label:'Ниже'}]:[])]} onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='moveUp')onMoveUp?.();if(event.nativeEvent.actionName==='moveDown')onMoveDown?.()}}>
        <Text style={s.widgetTitle}>{title}</Text>
        {!!subtitle && <Text style={s.widgetSubtitle}>{subtitle}</Text>}{!!aside && width <= 420 && <Text style={[s.widgetAsideInline, asideTone ? {color:asideTone}:null]}>{aside}</Text>}
      </View>
      {!!aside && width > 420 && <Text style={[s.widgetAside,asideTone ? {color:asideTone}:null]}>{aside}</Text>}
      {onHide && <Pressable accessibilityLabel={'Скрыть виджет «' + title + '»'} accessibilityRole="button" onPress={onHide} style={({pressed})=>[s.action,pressed&&s.selected]}><Minus size={16} color={palette.textSecondary}/></Pressable>}
    </View>
    {children}
  </GlassCard>
}


export function EmptyHint({ title = 'Мало данных', text }: { title?: string; text: string }) {
  const s = useThemedStyles(createStyles)
  return <View style={s.empty}><Text style={s.emptyTitle}>{title}</Text><Text style={s.emptyText}>{text}</Text></View>
}

function ChartColumn({ value, max, label, tone, active, muted, onPress }: {value:number;max:number;label:string;tone?:string;active?:boolean;muted?:boolean;onPress?:()=>void}) {
  const { accent, palette } = useTheme()
  const s = useThemedStyles(createStyles)
  const progress=useTransition(Math.max(value>0?4:0,Math.min(100,value/Math.max(1,max)*100)),0)
  const vertical=useAnimatedStyle(()=>({height:(String(progress.get())+'%') as `${number}%`}))
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active}} onPress={onPress} style={[s.chartColumn,muted&&s.dimmed]}>
    <View style={s.columnTrack}><Animated.View style={[s.columnFill,vertical,{backgroundColor:active?(tone??accent):colorMix(tone??accent,palette.surface,80)}]}/></View>
  </Pressable>
}

export function ActivityChart({series}: {series:ActivityDayPoint[]}) {
  const s=useThemedStyles(createStyles)
  const {palette}=useTheme()
  const [picked,setPicked]=useState<string>()
  const max=Math.max(...series.map(day=>day.count),1)
  const total=series.reduce((sum,day)=>sum+day.count,0)
  const ticks=activityTicks(max)
  const active=series.find(day=>day.date===picked)
  if (!series.some(day=>day.count>0)) return <EmptyHint title="Нет выполнений за период" text="Выполните задачу для графика"/>
  const labels=series.filter((_,i)=>i===0||i===Math.floor(series.length/2)||i===series.length-1)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={[s.large,{color:palette.success}]}>{active?.count??total}</Text><Text style={s.summaryCaption}>{active?active.label:"выполнено за период"}</Text></View>
    <View style={s.plot}>
      <View pointerEvents="none" style={s.grid}>{ticks.map((_,i)=><View key={i} style={s.gridLine}/>)}</View>
      <View style={s.columns}>{series.map(day=><ChartColumn key={day.date} value={day.count} max={max} label={day.label+': '+day.count} tone={palette.success} active={day.date===picked} muted={!!active&&day.date!==picked} onPress={()=>setPicked(day.date===picked?undefined:day.date)}/>)}</View>
      <View style={s.axis}>{ticks.map((n,i)=><Text style={s.caption} key={i}>{n}</Text>)}</View>
    </View>
    <View style={[s.chartLabels,{marginRight:28}]}>{labels.map(day=><Text key={day.date} style={s.caption}>{day.shortLabel}</Text>)}</View>
  </View>
}

export function HourBars({items}: {items:AnalyticsModel['hourBarStats']}) {
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  const {resolved}=useTheme()
  const {width}=useWindowDimensions()
  const [chartWidth,setChartWidth]=useState(0)
  const tone=resolved==='dark'?'#83b9ef':'#2869a8'
  if (!items.length) return <EmptyHint title="Пока пусто" text="Завершайте задачи в течение дня"/>
  const active=items.find(item=>item.key===picked)
  const overflow=items.length*52-8>(chartWidth||width-64)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={[s.large,{color:tone}]}>{active?.label??items[0].label}</Text><Text style={s.summaryCaption}>{active?.value??items[0].value} выполнено</Text></View>
    <ScrollView onLayout={e=>setChartWidth(e.nativeEvent.layout.width)} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.hours,!overflow&&s.hoursCentered]} showsVerticalScrollIndicator={false}>
      {items.map(item=><View key={item.key} style={s.hour}>
        <Text style={s.caption}>{item.value}</Text>
        <View style={s.hourBar}><ChartColumn value={item.percent} max={100} label={item.label+': '+item.value} tone={tone} active={picked===item.key} onPress={()=>setPicked(item.key===picked?undefined:item.key)}/></View>
        <Text style={s.caption}>{item.label}</Text>
      </View>)}
    </ScrollView>
    {overflow&&<Text style={s.caption}>Прокрутите график в сторону</Text>}
    <Text style={s.caption}>{active?active.label+' · '+active.value:'Пик активности: '+items[0].label}</Text>
  </View>
}


function polar(cx: number, cy: number, r: number, a: number) {
  return [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)]
}
function arc(cx: number, cy: number, r: number, a: number, b: number) {
  const [x1, y1] = polar(cx, cy, r, a)
  const [x2, y2] = polar(cx, cy, r, b)
  return 'M ' + x1 + ' ' + y1 + ' A ' + r + ' ' + r + ' 0 ' + (b-a > 180 ? 1 : 0) + ' 1 ' + x2 + ' ' + y2
}
function wedge(inner:number,outer:number,a:number,b:number,corner=16) {
  const span=b-a
  if(span<=0||outer<=inner)return ''
  const cr=Math.min(corner,(outer-inner)/2)
  const ao=Math.min(cr/outer*180/Math.PI,span/3)
  const ai=Math.min(cr/inner*180/Math.PI,span/3)
  const co=Math.min(cr,outer*Math.sin(ao*Math.PI/180))
  const ci=Math.min(cr,inner*Math.sin(ai*Math.PI/180))
  const p=(r:number,angle:number)=>polar(160,160,r,angle).map(v=>v.toFixed(2)).join(' ')
  return ['M '+p(outer-co,a),'Q '+p(outer,a)+' '+p(outer,a+ao),'A '+outer+' '+outer+' 0 '+(span-2*ao>180?1:0)+' 1 '+p(outer,b-ao),'Q '+p(outer,b)+' '+p(outer-co,b),'L '+p(inner+ci,b),'Q '+p(inner,b)+' '+p(inner,b-ai),'A '+inner+' '+inner+' 0 '+(span-2*ai>180?1:0)+' 0 '+p(inner,a+ai),'Q '+p(inner,a)+' '+p(inner+ci,a),'Z'].join(' ')
}
function categoryTone(p:Palette,accent:string,i:number,dark=true){
  return [p.success,dark?'#83b9ef':'#2869a8',dark?'#e5ad68':'#9a5908',dark?'#a99bf3':'#6553ae',dark?'#65c9ba':'#09776a',dark?'#e48ca1':'#a02e55',accent,p.textSecondary][i%8]
}

type LegendEntry = { key: string; label: string; value: string; color?: string; detail?: string }
function Legend({ rows, active, onSelect }: { rows: LegendEntry[]; active?: string; onSelect?: (key: string) => void }) {
  const s = useThemedStyles(createStyles)
  return <View style={s.rows}>{rows.map(row => <Pressable key={row.key} onPress={() => onSelect?.(row.key)} accessibilityRole={onSelect ? 'button' : undefined}
    accessibilityLabel={row.label + ': ' + row.value} accessibilityState={{ selected: active === row.key }} style={[s.legend, active === row.key && s.selected]}>
    {row.color && <View style={[s.dot,{backgroundColor:row.color}]} />}
    <View style={s.widgetCopy}><Text style={[s.legendLabel,{flex:0}]}>{row.label}</Text>{row.detail&&<Text style={s.caption}>{row.detail}</Text>}</View><Text style={s.legendValue}>{row.value}</Text>
  </Pressable>)}</View>
}

// The original ring stays anchored. Measured height lets scroll content
// follow the disclosure without shifting that ring or stacking another modal.
function DirectionDisclosure({ open, detail, tone, onClose, onPrevious, onNext, position }: {
  open: boolean; detail: DirectionDetail; tone: string; onClose: () => void;
  onPrevious?: () => void; onNext?: () => void; position?: string
}) {
  const { palette } = useTheme()
  const s = useThemedStyles(createStyles)
  const [height, setHeight] = useState(0)
  const reveal = useTransition(open ? height : 0, 0, 280)
  const clip = useAnimatedStyle(() => ({ height: Math.max(0, reveal.get()) }))
  return <Animated.View style={[s.directionClip, clip]} pointerEvents={open ? 'auto' : 'none'}
    accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
    <View style={s.directionMeasure} onLayout={e => setHeight(Math.ceil(e.nativeEvent.layout.height))}>
      <View testID={open ? 'analytics-direction-detail' : undefined} style={s.directionCard}>
        <View style={s.directionHead}>
          <View style={s.widgetCopy}>
            <Text accessibilityRole="header" style={s.widgetTitle}>{detail.title}</Text>
            <Text style={s.caption}>{detail.scope}</Text>
          </View>
          <PanelCloseButton testID="analytics-direction-close" label="Закрыть статистику" disabled={!open} onPress={onClose} />
        </View>
        <View style={s.summary}>
          <Text style={[s.large,{color:tone}]}>{detail.percent}%</Text>
          <Text style={s.summaryCaption}>прогресс</Text>
        </View>
        <View style={s.directionTrack} accessibilityRole="progressbar" accessibilityLabel={detail.title}
          accessibilityValue={{ min: 0, max: 100, now: detail.percent }}>
          <View style={[s.directionFill,{backgroundColor:tone,width:(Math.max(0,Math.min(100,detail.percent))+'%') as `${number}%`}]}/>
        </View>
        {detail.rows.map(item=><View key={item.label} style={s.directionStat}>
          <Text style={[s.legendLabel,{flexShrink:1}]}>{item.label}</Text><Text style={s.legendValue}>{item.value}</Text>
        </View>)}
        {(onPrevious || onNext) && <View style={s.directionNav}>
          <Pressable testID="analytics-direction-previous" accessibilityRole="button" accessibilityLabel="Предыдущий показатель"
            accessibilityState={{ disabled: !open || !onPrevious }} disabled={!open || !onPrevious} onPress={onPrevious} style={({pressed})=>[s.action,pressed&&s.selected]}>
            <ChevronLeft size={22} color={onPrevious ? palette.text : palette.textMuted}/>
          </Pressable>
          <Text style={s.caption}>{position}</Text>
          <Pressable testID="analytics-direction-next" accessibilityRole="button" accessibilityLabel="Следующий показатель"
            accessibilityState={{ disabled: !open || !onNext }} disabled={!open || !onNext} onPress={onNext} style={({pressed})=>[s.action,pressed&&s.selected]}>
            <ChevronRight size={22} color={onNext ? palette.text : palette.textMuted}/>
          </Pressable>
        </View>}
      </View>
    </View>
  </Animated.View>
}

export function DirectionProgress({ model }: { model: AnalyticsModel }) {
  const { palette, accent, resolved } = useTheme()
  const s = useThemedStyles(createStyles)
  const [picked, setPicked] = useState<string>()
  const [open, setOpen] = useState(false)
  const centerRef = useRef<ComponentRef<typeof Pressable>>(null)
  const { width } = useWindowDimensions()
  const extent=Math.max(1,Math.min(240,width-88))
  const branches = model.topBranchStats.slice(0,4)
  const branchMode = branches.length > 0
  const items = branchMode ? branches.map(b => ({ key:b.id,label:b.name,percent:b.progress,done:b.done,total:b.total,color:b.color })) :
    model.analyticsTasks.length || model.hasActivityData ? model.focusMetrics.slice(0,4).map((m,i) => ({key:m.key,label:m.label,percent:m.value,done:m.value,total:100,color:categoryTone(palette,accent,i,resolved==='dark')})) : []
  if (!items.length) return <EmptyHint text="Завершите задачи и этапы" />
  const chosen = items.find(x => x.key === picked)
  const active = open ? chosen : undefined
  const percent=active?.percent ?? (branchMode ? model.branchesProgressScore : model.focusScore)
  const detail = directionDetail(model, branchMode, chosen?.key)
  // The center opens the summary; selecting an arc or legend opens the same
  // disclosure for that direction (even a zero-valued ring's track is tappable).
  function select(key?:string) {
    if(open && key===active?.key) {setOpen(false);return}
    setPicked(key);setOpen(true)
  }
  function close() {
    setOpen(false)
    requestAnimationFrame(()=>{
      centerRef.current?.focus()
      if(Platform.OS!=='web') void AccessibilityInfo.isScreenReaderEnabled().then(enabled=>{
        const node=findNodeHandle(centerRef.current)
        if(enabled&&node!=null) AccessibilityInfo.setAccessibilityFocus(node)
      })
    })
  }
  // Summary is position 0; next/previous have explicit controls. This keeps
  // normal scrolling intact and avoids stealing a system back swipe.
  const index = chosen ? items.findIndex(item=>item.key===chosen.key)+1 : 0
  const change = (i:number) => {setPicked(i===0?undefined:items[i-1]?.key);setOpen(true)}
  const centerSize=Math.max(44,Math.min(96,extent*.38))
  return <View style={s.rows}>
    <View style={s.chartCenter}><View style={{width:extent,height:extent}}>
      <Svg width={extent} height={extent} viewBox="0 0 200 200">
        {items.map((item,i) => {
          const r = 86-i*14
          return <Path key={item.key+'track'} d={arc(100,100,r,-90,242)} fill="none" stroke={colorMix(item.color,palette.surface,15)} strokeWidth={10} strokeLinecap="round" onPress={()=>select(item.key)} />
        })}
        {items.map((item,i) => item.percent > 0 && <Path key={item.key} d={arc(100,100,86-i*14,-90,-90+Math.min(100,item.percent)*3.32)} fill="none" stroke={item.color} opacity={active && active.key !== item.key ? 0.3 : 1} strokeWidth={10} strokeLinecap="round" onPress={()=>select(item.key)} />)}
        <SvgText fontFamily={CHART_FONT} x={100} y={109} textAnchor="middle" fill={palette.text} fontSize={29} fontWeight="700">{percent}%</SvgText>
      </Svg>
      <Pressable ref={centerRef} testID="analytics-direction-overview" accessibilityRole="button" accessibilityState={{expanded:open&&!active}}
        accessibilityLabel={'Общий прогресс: '+(branchMode?model.branchesProgressScore:model.focusScore)+'%. '+(open&&!active?'Скрыть':'Подробнее')}
        onPress={()=>select(undefined)} style={[s.directionCenter,{width:centerSize,height:centerSize,left:(extent-centerSize)/2,top:(extent-centerSize)/2}]}>
        {open&&!active?<ChevronUp size={15} color={palette.textSecondary}/>:<ChevronDown size={15} color={palette.textSecondary}/>}
      </Pressable>
    </View></View>
    <View>
      <Legend rows={items.map(x=>({key:x.key,label:x.label,value:x.percent+'%',detail:branchMode?x.done+'/'+x.total:undefined,color:x.color}))} active={active?.key} onSelect={select}/>
      <DirectionDisclosure open={open} detail={detail} tone={chosen?.color??accent} onClose={close}
        position={(index+1)+' / '+(items.length+1)} onPrevious={index>0?()=>change(index-1):undefined} onNext={index<items.length?()=>change(index+1):undefined}/>
    </View>
  </View>
}

export function TypeStats({items}: {items:AnalyticsModel['taskTypeStats']}) {
  const {palette,accent,resolved}=useTheme()
  const {width}=useWindowDimensions()
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  const nonempty=items.filter(item=>item.count>0).slice(0,8)
  if(!nonempty.length)return <EmptyHint title="Нет задач" text="Добавьте задачи для сравнения"/>
  const max=Math.max(...nonempty.map(item=>item.count)),step=360/nonempty.length
  const active=nonempty.find(item=>item.key===picked)
  const total=nonempty.reduce((sum,item)=>sum+item.count,0)
  const extent=Math.max(1,Math.min(width>420?280:240,width-88))
  return <View style={s.rows}>
    <View style={s.chartCenter}><Svg width={extent} height={extent} viewBox="0 0 320 320">
      {nonempty.map((item,i)=><Path key={item.key+'track'} d={wedge(34,138,-90+step*i+2.5,-90+step*(i+1)-2.5)} fill={palette.surface3}/>)}
      {nonempty.map((item,i)=><Path key={item.key} d={wedge(34,34+104*Math.max(.12,item.count/max),-90+step*i+2.5,-90+step*(i+1)-2.5,14)} fill={categoryTone(palette,accent,i,resolved==='dark')} opacity={active&&active.key!==item.key?0.35:1} onPress={()=>setPicked(item.key===picked?undefined:item.key)}/>)}
      <SvgText fontFamily={CHART_FONT} x={160} y={169} textAnchor="middle" fontSize={String(active?.count??total).length>3?19:28} fontWeight="700" fill={palette.text}>{active?.count??total}</SvgText>
    </Svg></View>
    <Legend rows={nonempty.map((item,i)=>({key:item.key,label:item.label,value:String(item.count),color:categoryTone(palette,accent,i,resolved==='dark')}))} active={picked} onSelect={key=>setPicked(key===picked?undefined:key)}/>
    <Text style={s.caption}>{active?active.label+' · '+active.count+' задач':nonempty.reduce((sum,item)=>sum+item.count,0)+' задач · '+nonempty.length+' категорий'}</Text>
  </View>
}

export function BalanceBars({ metrics, score }: { metrics: FocusMetric[]; score: number }) {
  const { palette, resolved } = useTheme()
  const accent=resolved==='dark'?'#a99bf3':'#6553ae'
  const s = useThemedStyles(createStyles)
  const [picked, setPicked] = useState<string>()
  const pts = (factor: number, values = false) => metrics.map((m,i)=>polar(140,140,102*factor*(values?m.value/100:1),-90+i*360/metrics.length))
  const toString = (p: number[][]) => p.map(n=>n.join(',')).join(' ')
  const axes = pts(1)
  const active = metrics.findIndex(m=>m.key===picked)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={[s.large,{color:accent}]}>{active>=0?metrics[active].value:score}%</Text><Text style={s.summaryCaption}>{active>=0?metrics[active].label:'Средний баланс'}</Text></View>
    <View style={s.chartCenter}><Svg width="100%" height={256} viewBox="0 0 280 280">
      {[.25,.5,.75,1].map(f=><Polygon key={f} points={toString(pts(f))} fill="none" stroke={palette.uiBorder} strokeWidth={1.5}/>)}
      {axes.map(([x,y],i)=><Line key={i} x1={140} y1={140} x2={x} y2={y} stroke={palette.uiBorder}/>)}
      <Polygon points={toString(pts(1,true))} fill={accent} fillOpacity={.18} stroke={accent} strokeWidth={2}/>
      {pts(1,true).map(([x,y],i)=><Circle key={metrics[i].key} cx={x} cy={y} r={i===active?6:4} fill={accent} onPress={()=>setPicked(metrics[i].key)} />)}
      {pts(1.2157).map(([x,y],i)=><SvgText fontFamily={CHART_FONT} key={i} x={x} y={y+4} textAnchor="middle" fontSize={16} fill={palette.textSecondary}>{i+1}</SvgText>)}
    </Svg></View>
    <Legend rows={metrics.map((m,i)=>({key:m.key,label:(i+1)+'. '+m.label,value:m.value+'%'}))} active={picked} onSelect={key=>setPicked(key===picked?undefined:key)}/>
    <Text style={s.caption}>{active >= 0 ? metrics[active].label + ': ' + metrics[active].value+'%' : 'Среднее: '+score+'%'}</Text>
  </View>
}

function Metric({value,label,icon:Icon}: {value:string|number;label:string;icon?:Icon}) {
  const s=useThemedStyles(createStyles)
  const {palette}=useTheme()
  return <View style={s.metric}>{Icon&&<Icon color={palette.textSecondary} size={12}/>}<Text style={s.metricFigure} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65}>{value}</Text><Text style={s.caption}>{label}</Text></View>
}
const habitIcons: Record<string,Icon>={dumbbell:Dumbbell,brain:Brain,'book-open':BookOpen,droplet:Droplet,phone:Phone,moon:Moon,heart:Heart,footprints:Footprints,'wallet-cards':WalletCards,bed:Bed,utensils:Utensils,coffee:Coffee,briefcase:Briefcase,code:Code,target:Target}
function habitIcon(title:string){return habitIcons[habitIconForTitle(title)]??Target}

export function HabitsWidget({model}: {model:AnalyticsModel}) {
  const s=useThemedStyles(createStyles)
  const {palette}=useTheme()
  const [picked,setPicked]=useState<number>()
  if (!model.habitsCount) return <EmptyHint title="Нет привычек" text="Создайте привычки"/>
  const ticks=24, filled=activeProgressTicks(model.activeHabitsToday,model.habitsCount,ticks)
  const pct=Math.round(model.activeHabitsToday/model.habitsCount*100)
  const allTicks=Array.from({length:ticks},(_,i)=>i+1)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={[s.large,{color:palette.success}]}>{pct}%</Text><Text style={s.summaryCaption}>{model.activeHabitsToday} из {model.habitsCount} привычек</Text></View>
    <View style={s.dotGrid} accessibilityLabel={'Прогресс '+pct+'%'}>
      {[allTicks.slice(0,12),allTicks.slice(12)].map((row,i)=><View key={i} style={s.ticks}>{row.map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={'Сегмент '+n+' из '+ticks} onPress={()=>setPicked(n===picked?undefined:n)} style={[s.tick,n<=filled&&{backgroundColor:palette.success},n===picked&&{borderWidth:2,borderColor:palette.text}]}/>)}</View>)}
    </View>
    {!!picked && <Text style={s.caption}>{'Сегмент '+picked+' из '+ticks+(picked<=filled?' · в прогрессе':' · ещё не заполнен')}</Text>}
    <View style={s.metrics}>
      <Metric value={model.periodAverage} label="/день" icon={Zap}/><Metric value={model.currentStreak} label="серия" icon={Flame}/><Metric value={model.longestStreak} label="рекорд" icon={Crown}/>
    </View>
  </View>
}

export function ActivityPulse({ model }: { model: AnalyticsModel }) {
  const s=useThemedStyles(createStyles)
  const {accent,palette,resolved}=useTheme()
  const [picked,setPicked]=useState<string>()
  if (!model.hasActivityData && !model.focusScore) return <EmptyHint title="Нет сигнала" text="Завершите задачи для графика" />
  const series=model.activitySeries.map(day=>day.count)
  const max=Math.max(1,...series)
  const layers=model.focusMetrics.slice(0,4)
  const active=layers.find(layer=>layer.key===picked)
  const detail=active?active.label+': '+active.value+'%':model.periodTotal?'Пульс · '+model.periodTotal+' за период · пик '+max:'Сигнал слабый'
  return <View style={s.rows}>
    <Svg width="100%" height={160} viewBox="0 0 320 160">
      <Line x1={0} x2={320} y1={80} y2={80} stroke={palette.uiBorder} strokeDasharray="4 6"/>
      {layers.map((layer,index)=>{
        const baseline=51+index*19,energy=Math.max(0,layer.value/100),tone=categoryTone(palette,accent,index,resolved==='dark')
        const points=Array.from({length:81},(_,i)=>{
          const at=i/80*Math.max(0,series.length-1)
          const low=Math.floor(at),high=Math.min(series.length-1,low+1)
          const sample=((series[low]??0)+((series[high]??0)-(series[low]??0))*(at-low))/max
          return [i*4,baseline-sample*energy*38]
        })
        const line=points.map(point=>point.join(',')).join(' ')
        const dim=active&&active.key!==layer.key
        return <ReactFragment key={layer.key}>
          <Polygon points={'0,'+(baseline+12)+' '+line+' 320,'+(baseline+12)} fill={tone} fillOpacity={dim ? .02 : .09}/>
          <Polyline points={line} fill="none" stroke={tone} strokeWidth={active?.key===layer.key?2.5:1.6} strokeOpacity={dim ? .18 : 1-index*.16}/>
        </ReactFragment>
      })}
    </Svg>
    <Text style={s.caption}>{detail}</Text>
    <View style={s.scale}>{layers.map((layer,index)=><Pressable key={layer.key} onPress={()=>setPicked(layer.key)} accessibilityRole="button" accessibilityLabel={layer.label+': '+layer.value+'%'} style={s.pulseLabel}>
      <View style={[s.dot,{backgroundColor:categoryTone(palette,accent,index,resolved==='dark'),opacity:1-index*.16}]}/><Text style={s.caption}>{layer.label}</Text>
    </Pressable>)}</View>
  </View>
}

export function HabitToday({items}: {items:AnalyticsModel['habitStats']}) {
  const {palette,accent}=useTheme()
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  const [gridWidth,setGridWidth]=useState(0)
  if (!items.length)return <EmptyHint title="Нет привычек" text="Добавьте привычки"/>
  const done=items.filter(item=>item.activeToday).length, waiting=items.length-done
  const cols=habitGridColumns(items.length)
  const size=gridWidth?Math.floor(Math.max(0,(gridWidth-(cols-1)*8)/cols)):undefined
  const selected=items.find(item=>item.id===picked)
  const fallbacks=[palette.success,palette.warning,'#c9b06a','#c08a52',palette.danger,accent]
  return <View style={s.rows}>
    <View style={s.summary}><Text style={s.large}>{done}</Text><Text style={s.caption}>из {items.length}</Text></View>
    <View style={s.habitGrid} onLayout={e=>setGridWidth(e.nativeEvent.layout.width)}>
      {items.map((item,index)=>{
        const Icon=habitIcon(item.title), tone=item.color||fallbacks[index%fallbacks.length], hot=picked===item.id
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title+', '+item.label} accessibilityState={{selected:hot}} onPress={()=>setPicked(hot?undefined:item.id)} style={[s.habitDot,{width:size??`${100/cols-3}%`,backgroundColor:colorMix(tone,palette.surface,hot?52:item.activeToday?36:16)}]}>
          <Icon size={22} color={tone}/>
        </Pressable>
      })}
    </View>
    <Text style={s.caption}>{selected?selected.title+' · '+selected.streak+'д':done+' закрыто · '+waiting+' ждут'}</Text>
    <View style={s.metrics}><Metric value={Math.round(done/items.length*100)+'%'} label="сегодня"/><Metric value={waiting} label="ждут"/></View>
  </View>
}

export function HabitWeek({model}: {model:AnalyticsModel}) {
  const s=useThemedStyles(createStyles)
  const {palette}=useTheme()
  const [picked,setPicked]=useState<string>()
  if (!model.habitsCount)return <EmptyHint title="Нет данных за неделю" text="Отметьте привычки на неделе"/>
  const streak=Math.max(0,...model.habitStats.map(h=>h.streak)), best=Math.max(0,...model.habitStats.map(h=>h.longest))
  const doneDays=model.habitWeekDays.filter(d=>d.done).length
  const active=model.habitWeekDays.find(d=>d.key===picked)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={s.large}>{streak}</Text><Text style={s.caption}>{plural(streak,'день','дня','дней')} подряд</Text></View>
    {model.habitWeekDays.map(day=>{
      const ratio=day.count/Math.max(day.total,1),level=ratio<=0?0:ratio<.25?1:ratio<.5?2:ratio<.75?3:4
      return <Pressable key={day.key} style={[s.weekRow,(day.isToday||day.key===picked)&&s.selected]} onPress={()=>setPicked(day.key===picked?undefined:day.key)} accessibilityRole="button" accessibilityLabel={day.key+': '+day.count+' из '+day.total}>
        <Text style={s.shortLabel}>{day.label}</Text><View style={s.weekTrack}><View style={[s.weekFill,{width:`${Math.max(0,Math.min(100,ratio*100))}%`,backgroundColor:colorMix(palette.success,palette.surface3,[0,45,64,80,95][level])}]}/></View><Text style={s.caption}>{day.count}</Text>
      </Pressable>
    })}
    <Text style={s.caption}>{active?active.key+': '+active.count+'/'+active.total:'Завершено дней: '+doneDays}</Text>
    <View style={s.metrics}><Metric value={doneDays} label="дней"/>{best>0&&<Metric value={best} label="рекорд"/>}</View>
  </View>
}

export function HabitMix({items}: {items:{key:string;label:string;value:number;color:string}[]}) {
  const {palette}=useTheme()
  const {width}=useWindowDimensions()
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  const sorted=[...items].filter(item=>item.value>0).sort((a,b)=>b.value-a.value)
  const total=sorted.reduce((sum,item)=>sum+item.value,0)
  const rest=sorted.slice(5)
  const shown=sorted.length>6?[...sorted.slice(0,5),{key:'other-habits',label:'Другие',value:rest.reduce((sum,item)=>sum+item.value,0),color:palette.textMuted}]:sorted
  if(!total)return <EmptyHint title="Нет отметок за период" text="Отмечайте привычки"/>
  const selected=shown.find(item=>item.key===picked)
  const active=selected??shown[0]
  const extent=Math.max(1,Math.min(width-88,210))
  return <View style={s.rows}>
    <View style={s.chartCenter}><Svg width={extent} height={extent} viewBox="0 0 120 120">
      {shown.map((item,index)=>{
        const start=-90+shown.slice(0,index).reduce((sum,entry)=>sum+entry.value,0)/total*360
        const span=item.value/total*360,gap=Math.min(12,Math.max(span/2-.2,0)),a=start+gap,b=start+span-gap
        return <Path key={item.key} d={arc(60,60,48,a,b)} fill="none" stroke={item.color} opacity={selected&&selected.key!==item.key?0.5:1} strokeWidth={12} strokeLinecap="round" onPress={()=>setPicked(picked===item.key?undefined:item.key)}/>
      })}
      <SvgText fontFamily={CHART_FONT} x={60} y={60} fontSize={20} fontWeight="700" fill={palette.text} textAnchor="middle">{Math.round(active.value/total*100)}%</SvgText>
      <SvgText fontFamily={CHART_FONT} x={60} y={72} fontSize={7.5} fill={palette.textSecondary} textAnchor="middle">{active.label.length>10?active.label.slice(0,9)+'…':active.label}</SvgText>
    </Svg></View>
    <Text style={s.caption}>{selected?selected.label+' · '+selected.value+' · '+Math.round(selected.value/total*100)+'%':sorted.length+' '+plural(sorted.length,'привычка','привычки','привычек')+' · '+total+' '+plural(total,'отметка','отметки','отметок')}</Text>
    <Legend rows={shown.map(item=>({key:item.key,label:item.label,color:item.color,value:Math.round(item.value/total*100)+'%'}))} active={picked} onSelect={key=>setPicked(key===picked?undefined:key)}/>
  </View>
}

export function HabitTrend({ series, compact=false }: { series: ActivityDayPoint[]; compact?:boolean }) {
  const { accent }=useTheme()
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  const total=series.reduce((sum,item)=>sum+item.count,0)
  if (!total) return <EmptyHint title="Нет динамики" text="Отмечайте привычки ежедневно"/>
  const max=Math.max(1,...series.map(p=>p.count))
  const pts=series.map((p,i)=>[8+i*304/Math.max(1,series.length-1),102-p.count/max*90])
  const coords=pts.map(n=>n.join(',')).join(' ')
  const active=series.find(p=>p.date===picked)
  return <View style={s.rows}>
    <View style={s.summary}><Text style={s.large}>{total}</Text><Text style={s.caption}>{compact?'выполнено':plural(total,'отметка','отметки','отметок')}</Text></View>
    <Svg width="100%" height={compact?90:120} viewBox="0 0 320 112">
      <Polygon points={'8,108 '+coords+' 312,108'} fill={accent} fillOpacity={.12}/>
      <Polyline points={coords} stroke={accent} strokeWidth={2} fill="none" strokeLinejoin="round"/>
      {pts.map(([x,y],i)=><Circle key={series[i].date} cx={x} cy={y} r={series[i].date===picked?5:3} fill={accent} onPress={()=>setPicked(series[i].date)}/>)}
    </Svg>
    <View style={s.chartLabels}><Text style={s.caption}>{series[0]?.shortLabel}</Text><Text style={s.caption}>{series.at(-1)?.shortLabel}</Text></View>
    <Text style={s.caption}>{active?active.label+' · '+active.count:'Всего за период: '+total}</Text><View style={s.metrics}><Metric value={(total/series.length).toFixed(1)} label="ср. /день"/><Metric value={max} label="пик"/></View>
  </View>
}
export function HabitTop({model}: {model:AnalyticsModel}) {
  const s=useThemedStyles(createStyles)
  const {accent,palette}=useTheme()
  const [picked,setPicked]=useState<string>()
  const sorted=[...model.habitStats].sort((a,b)=>b.streak-a.streak||b.completions-a.completions||a.title.localeCompare(b.title,'ru')).slice(0,6)
  if (!sorted.length)return <EmptyHint title="Нет привычек" text="Отметьте первую привычку"/>
  const max=Math.max(1,...sorted.map(h=>h.streak||h.longest))
  const current=sorted.find(h=>h.id===picked)
  return <View style={s.rows}>
    <View style={s.leaderRow}>{sorted.map((item,i)=>{
      const Icon=habitIcon(item.title),filled=leaderBarCount(item.streak,item.longest,max),tone=item.activeToday?accent:palette.textSecondary
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title+': стрик '+item.streak} onPress={()=>setPicked(picked===item.id?undefined:item.id)} style={[s.leaderColumn,picked===item.id&&s.selected]}>
        <View style={s.leaderStack}>{Array.from({length:7},(_,n)=><View key={n} style={[s.leaderBar,{backgroundColor:n<filled?colorMix(tone,palette.surface,85):palette.surface3}]}/>)}</View>
        <View style={[s.leaderIcon,{backgroundColor:colorMix(tone,palette.surface,item.activeToday?30:14)}]}><Icon size={18} color={tone}/></View>
        <Text style={s.metricValue}>{item.streak}д</Text><Text style={s.caption}>{i+1}</Text>
      </Pressable>
    })}</View>
    <Text style={s.caption}>{current?current.title+' · '+current.streak+'д':'Топ '+sorted.length+' по стрику'}</Text>
  </View>
}

export function Heatmap({days}: {days:ActivityDayPoint[]}) {
  const {palette,resolved}=useTheme()
  const accent=resolved==='dark'?'#83b9ef':'#2869a8'
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  if (!days.some(d=>d.count>0))return <EmptyHint title="Пока пусто" text="Завершите задачи для карты"/>
  const active=days.find(d=>d.date===picked)
  const tone=(level:number)=>level===0?colorMix(palette.text,palette.surface,7):colorMix(accent,palette.surface,[0,22,48,74,98][level])
  const rows=heatmapRows(days)
  return <View style={s.rows}>
    <View style={s.heatGrid}>{rows.map((week,i)=><View key={i} style={s.heatRow}>{week.map((d,j)=>d?<Pressable key={d.date} accessibilityRole="button" accessibilityLabel={d.label+': '+d.count+' выполнений'} accessibilityState={{selected:d.date===picked}} onPress={()=>setPicked(d.date===picked?undefined:d.date)} style={[s.heatCell,{backgroundColor:tone(heatLevel(d.count))},active&&d.date!==picked&&s.dimmed,d.date===picked&&s.selected]}>
      {d.date===picked?<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={[s.metricValue,{color:palette.text,maxWidth:'100%'}]}>{d.count}</Text>:d.isToday?<View style={[s.todayMark,{backgroundColor:heatLevel(d.count)>=3?palette.textInverse:palette.text}]}/>:null}
    </Pressable>:<View key={j} style={s.heatCell}/>)}</View>)}</View>
    <Text style={s.caption}>{active?active.count+' · '+active.label:days.filter(d=>d.count>0).length+' активных дней из 30'}</Text>
    <View style={s.scale}><Text style={s.caption}>меньше</Text>{[0,1,2,3,4].map(v=><View key={v} style={[s.scaleCell,{backgroundColor:tone(v)}]}/>)}<Text style={s.caption}>больше</Text></View>
  </View>
}

export function TagStats({items}: {items:AnalyticsModel['tagStats']}) {
  const s=useThemedStyles(createStyles)
  const [picked,setPicked]=useState<string>()
  if (!items.length)return <EmptyHint title="Нет тегов" text="Добавьте теги к задачам"/>
  const top=items[0],max=Math.max(1,...items.map(tag=>tag.total))
  const active=items.find(tag=>tag.id===picked)
  return <View style={s.rows}>
    {items.map(tag=><Pressable key={tag.id} accessibilityRole="button" accessibilityLabel={tag.name+': '+tag.total+' · '+tag.share+'%'} onPress={()=>setPicked(tag.id===picked?undefined:tag.id)} style={[s.tagRow,active&&tag.id!==picked&&s.dimmed]}>
      <View style={s.tagHead}><View style={[s.dot,{backgroundColor:tag.color}]}/><Text style={s.legendLabel}>{tag.name}</Text><Text style={s.caption}>{tag.total}</Text><Text style={[s.metricValue,s.tagShare]}>{tag.share}%</Text></View>
      <View style={s.tagTrack}><View style={[s.tagFill,{backgroundColor:tag.color,width:`${Math.max(8,Math.round(tag.total/max*100))}%`}]}/></View>
    </Pressable>)}
    <Text style={s.caption}>{active?active.name+' · '+active.done+'/'+active.total+' выполнено · '+active.percent+'%':'Преобладает '+top.name+' · '+top.share+'% · '+items.length+' тегов'}</Text>
  </View>
}


const createStyles=(p:Palette,accent:string)=>StyleSheet.create({
  widget:{gap:space[3],backgroundColor:p.surface,borderWidth:StyleSheet.hairlineWidth,borderColor:p.uiBorder,padding:space[4],borderRadius:radius.card,minWidth:0},
  directionCenter:{position:'absolute',alignItems:'center',justifyContent:'flex-end',paddingBottom:2,borderRadius:radius.pill},
  directionClip:{overflow:'hidden',width:'100%'},directionMeasure:{position:'absolute',top:0,left:0,right:0,paddingTop:space[3]},
  directionCard:{borderRadius:radius.md,borderWidth:StyleSheet.hairlineWidth,borderColor:p.uiBorder,padding:space[3],backgroundColor:p.surface2,gap:space[2]},
  directionHead:{flexDirection:'row',alignItems:'flex-start',gap:space[2]},directionTrack:{height:6,borderRadius:radius.pill,backgroundColor:p.surface3,overflow:'hidden'},directionFill:{height:'100%',borderRadius:radius.pill},
  directionStat:{minHeight:30,flexDirection:'row',alignItems:'center',gap:space[3]},directionNav:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  widgetWide:{padding:space[5]},widgetHead:{flexDirection:'row',alignItems:'center',gap:space[2],paddingBottom:space[1]},widgetCopy:{flex:1,gap:3,minWidth:0,flexShrink:1},
  icon:{width:40,height:40,flexShrink:0,borderRadius:radius.sm,alignItems:'center',justifyContent:'center',backgroundColor:p.surface2},
  widgetTitle:{color:p.text,fontSize:type.lg,fontWeight:weight.semibold,flexShrink:1},widgetSubtitle:{color:p.textSecondary,fontSize:type.xs,flexShrink:1,lineHeight:16},widgetAside:{color:p.textMuted,fontSize:type.xs,fontWeight:weight.semibold,maxWidth:112,flexShrink:1},widgetAsideInline:{color:p.textMuted,fontSize:type.xs,fontWeight:weight.semibold,flexShrink:1},
  action:{width:44,height:44,flexShrink:0,alignItems:'center',justifyContent:'center',borderRadius:radius.sm},
  empty:{minHeight:64,paddingVertical:space[3],paddingHorizontal:space[1],alignItems:'center',justifyContent:'center',gap:4},emptyTitle:{color:p.text,fontSize:type.sm,fontWeight:weight.semibold,textAlign:'center'},emptyText:{color:p.textMuted,fontSize:type.xs,textAlign:'center'},
  rows:{gap:space[2]},caption:{color:p.textMuted,fontSize:type.xs,fontVariant:['tabular-nums']},plot:{height:128,flexDirection:'row',position:'relative',gap:space[2]},
  grid:{position:'absolute',top:0,bottom:0,left:0,right:28,justifyContent:'space-between'},gridLine:{height:StyleSheet.hairlineWidth,backgroundColor:p.uiBorder},axis:{width:20,justifyContent:'space-between',alignItems:'flex-end'},
  columns:{flex:1,flexDirection:'row',alignItems:'stretch',gap:2,minWidth:0},chartColumn:{flex:1,minWidth:0,justifyContent:'flex-end'},columnTrack:{height:'100%',overflow:'hidden',borderRadius:radius.sm,backgroundColor:p.surface2,justifyContent:'flex-end'},
  columnFill:{width:'100%',backgroundColor:accent,borderTopLeftRadius:radius.sm,borderTopRightRadius:radius.sm},
  chartLabels:{flexDirection:'row',justifyContent:'space-between',gap:space[2]},hours:{gap:space[2],paddingBottom:space[1]},hoursCentered:{flexGrow:1,justifyContent:'center'},hour:{width:44,alignItems:'center',gap:4},hourBar:{height:128,width:44},
  legend:{flexDirection:'row',alignItems:'center',gap:space[2],minHeight:28,paddingHorizontal:space[1],borderRadius:radius.xs},selected:{backgroundColor:colorMix(accent,p.surface,15)},legendLabel:{color:p.textSecondary,fontSize:type.sm,flex:1,minWidth:0},legendValue:{color:p.text,fontSize:type.sm,fontWeight:weight.semibold,fontVariant:['tabular-nums']},dot:{width:8,height:8,borderRadius:radius.pill},
  summary:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',gap:space[2]},summaryCaption:{color:p.textSecondary,fontSize:type.sm,flexShrink:1},large:{color:p.text,fontSize:36,fontWeight:weight.bold,lineHeight:42,fontVariant:['tabular-nums']},medium:{color:p.text,fontSize:type.lg,fontWeight:weight.semibold},
  metrics:{flexDirection:'row',flexWrap:'wrap',gap:space[3],alignItems:'stretch'},metric:{flex:1,minWidth:0,alignItems:'flex-start',justifyContent:'center',gap:3,paddingVertical:space[1]},metricFigure:{color:p.text,fontSize:23,lineHeight:28,fontWeight:weight.semibold,fontVariant:['tabular-nums'],maxWidth:'100%'},metricValue:{color:p.text,fontSize:type.sm,fontWeight:weight.semibold,fontVariant:['tabular-nums']},
  dotGrid:{gap:6},ticks:{flexDirection:'row',gap:6},tick:{flex:1,aspectRatio:1,backgroundColor:p.surface3,borderRadius:radius.pill},tickFilled:{backgroundColor:accent},shortLabel:{color:p.textSecondary,width:24,fontSize:type.xs},
  habitGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},habitDot:{aspectRatio:1,borderRadius:radius.pill,alignItems:'center',justifyContent:'center'},
  weekRow:{flexDirection:'row',gap:space[2],alignItems:'center',minHeight:28,paddingHorizontal:space[1],borderRadius:radius.xs},weekTrack:{flex:1,height:20,borderRadius:6,backgroundColor:p.surface3,overflow:'hidden'},weekFill:{height:'100%',borderRadius:6},
  leaderRow:{flexDirection:'row',gap:4},leaderColumn:{flex:1,minWidth:0,alignItems:'center',gap:4,borderRadius:radius.xs,paddingVertical:space[1]},leaderStack:{width:'100%',height:121,maxWidth:36,flexDirection:'column-reverse',gap:4},leaderBar:{flex:1,borderRadius:5},leaderIcon:{width:32,maxWidth:'100%',height:32,borderRadius:radius.xs,alignItems:'center',justifyContent:'center'},dimmed:{opacity:.4},
  heatGrid:{gap:4},heatRow:{flexDirection:'row',gap:4},heatCell:{flex:1,aspectRatio:1,borderRadius:radius.pill,alignItems:'center',justifyContent:'center'},todayMark:{width:5,height:5,borderRadius:radius.pill},scale:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4,alignSelf:'flex-end'},scaleCell:{width:10,height:10,borderRadius:radius.pill},pulseLabel:{flexDirection:'row',alignItems:'center',gap:4},
  tagRow:{gap:4,paddingVertical:space[1]},tagHead:{flexDirection:'row',alignItems:'center',gap:space[2]},tagTrack:{height:12,borderRadius:radius.pill,overflow:'hidden',backgroundColor:p.surface3},tagFill:{height:'100%',borderRadius:radius.pill},tagShare:{minWidth:36,textAlign:'right'},chartCenter:{alignItems:'center'},centerCaption:{textAlign:'center'},
})
