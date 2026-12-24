import { MenuActionRow } from '@/components/ui/MenuActionRow'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Fragment, type ReactNode, useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'

import Activity from 'lucide-react-native/icons/activity'
import Clock from 'lucide-react-native/icons/clock'
import Target from 'lucide-react-native/icons/target'
import LayoutGrid from 'lucide-react-native/icons/layout-grid'
import Radar from 'lucide-react-native/icons/radar'
import Flame from 'lucide-react-native/icons/flame'
import CheckCircle from 'lucide-react-native/icons/circle-check'
import CalendarDays from 'lucide-react-native/icons/calendar-days'
import PieChart from 'lucide-react-native/icons/chart-pie'
import TrendingUp from 'lucide-react-native/icons/trending-up'
import Crown from 'lucide-react-native/icons/crown'
import CalendarRange from 'lucide-react-native/icons/calendar-range'
import Tags from 'lucide-react-native/icons/tags'
import Plus from 'lucide-react-native/icons/plus'
import Minus from 'lucide-react-native/icons/minus'
import Sparkles from 'lucide-react-native/icons/sparkles'
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal'
import Check from 'lucide-react-native/icons/check'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { colorMix, inkFor } from '@/components/timi/timiTheme'

import { ActivityChart, ActivityPulse, BalanceBars, DirectionProgress, HabitsWidget, HabitMix, HabitToday, HabitTop, HabitTrend, HabitWeek, Heatmap, HourBars, TagStats, TypeStats, Widget, EmptyHint } from '@/components/analytics/widgets'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { useTabInset } from '@/components/ui/tabInset'

import { LiquidButton } from '@/components/ui/LiquidButton'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { GlassCard } from '@/components/ui/GlassCard'
import { radius, space, type, weight } from '@/constants/theme'
import { buildAnalytics, type AnalyticsRangeDays } from '@/lib/analytics'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import { useWorkspace } from '@/lib/workspace'

const RANGES: { key: AnalyticsRangeDays; label: string }[] = [{key:7,label:'7 дней'},{key:14,label:'14 дней'},{key:30,label:'30 дней'}]
const FILTERS = ['Все','Задачи','Привычки','Доски','Время','Теги'] as const
const FILTER_ICONS = [LayoutGrid, CheckCircle, Flame, Target, Clock, Tags] as const
const FILTER_TONE = (group: typeof FILTERS[number], p: Palette, dark: boolean) => {
  switch(group){
    case 'Задачи': return p.success
    case 'Привычки': return dark ? '#e5ad68' : '#9a5908'
    case 'Доски': return dark ? '#a99bf3' : '#6553ae'
    case 'Время': return dark ? '#83b9ef' : '#2869a8'
    case 'Теги': return dark ? '#65c9ba' : '#09776a'
    default: return p.text
  }
}
const WIDGETS = [
  {id:'activity',group:'Задачи',title:'Выполнения',subtitle:'Выполненные задачи по дням',icon:Activity},
  {id:'hours',group:'Время',title:'Часы пик',subtitle:'Самые продуктивные часы',icon:Clock},
  {id:'focus',group:'Доски',title:'Направления',subtitle:'Прогресс веток и этапов',icon:Target},
  {id:'categories',group:'Задачи',title:'Категории',subtitle:'Задачи по типам',icon:LayoutGrid},
  {id:'radar',group:'Доски',title:'Радар',subtitle:'Баланс направлений',icon:Radar},
  {id:'habits',group:'Привычки',title:'Привычки',subtitle:'Прогресс привычек',icon:Flame},
  {id:'habitToday',group:'Привычки',title:'Привычки сегодня',subtitle:'Что выполнено сегодня',icon:CheckCircle},
  {id:'habitWeek',group:'Привычки',title:'Привычки за неделю',subtitle:'Привычки за семь дней',icon:CalendarDays},
  {id:'habitMix',group:'Привычки',title:'Смесь привычек',subtitle:'Доля отметок по привычкам',icon:PieChart},
  {id:'habitTrend',group:'Привычки',title:'Тренд привычек',subtitle:'Отметки привычек по дням',icon:TrendingUp},
  {id:'habitTop',group:'Привычки',title:'Топ привычек',subtitle:'Самые длинные серии',icon:Crown},
  {id:'heatmap',group:'Время',title:'Тепловая карта',subtitle:'Активность за 30 дней',icon:CalendarRange},
  {id:'tags',group:'Теги',title:'Теги',subtitle:'Задачи по тегам',icon:Tags},
] as const
type WidgetId = typeof WIDGETS[number]['id']
const IDS = WIDGETS.map(w=>w.id)
type Preferences = { hidden: WidgetId[]; order: WidgetId[]; range: AnalyticsRangeDays }
const initial=():Preferences=>({hidden:[],order:[...IDS],range:14})
function validIds(value:unknown):WidgetId[]{
  return Array.isArray(value)?[...new Set(value.filter((id):id is WidgetId=>IDS.includes(id as WidgetId)))]:[]
}
function preferences(raw:unknown):Preferences{
  if(Array.isArray(raw))return {...initial(),hidden:validIds(raw)}
  if(!raw||typeof raw!=='object')return initial()
  const p=raw as Record<string,unknown>, order=validIds(p.order)
  return {hidden:validIds(p.hidden),order:[...order,...IDS.filter(id=>!order.includes(id))],range:p.range===7||p.range===14||p.range===30?p.range:14}
}

export function AnalyticsPanel({ heading }: { heading?: ReactNode }) {
  const { user, devMode } = useSession()
  const key = !devMode && user?.id ? 'cof-analytics-widgets:' + user.id : ''
  return <AnalyticsContent key={devMode ? 'dev-local' : user?.id ?? 'guest'} storageKey={key} heading={heading}/>
}

function AnalyticsContent({ heading, storageKey: key }: { heading?: ReactNode; storageKey:string }) {
  const [filter,setFilter]=useState<typeof FILTERS[number]>('Все')
  const [manage,setManage]=useState(false)
  const [filterOpen,setFilterOpen]=useState(false)
  const [prefs,setPrefs]=useState<Preferences>(initial)
  const [loadedKey,setLoadedKey]=useState<string|null>(key ? null : key)
  useEffect(()=>{
    let live=true
    if(!key)return
    AsyncStorage.getItem(key).then(raw=>{
      if(!live)return
      try{setPrefs(preferences(raw?JSON.parse(raw):null))}catch{setPrefs(initial())}
    }).catch(()=>undefined).finally(()=>{if(live)setLoadedKey(key)})
    return ()=>{live=false}
  },[key])
  useEffect(()=>{
    if(loadedKey===key&&key)void AsyncStorage.setItem(key,JSON.stringify(prefs)).catch(()=>undefined)
  },[key,loadedKey,prefs])

  const { data, loading } = useWorkspace()
  const tabInset = useTabInset()
  const { palette,accent,resolved } = useTheme()
  const s = useThemedStyles(createStyles)
  const model=useMemo(()=>data?buildAnalytics({workspace:data,rangeDays:prefs.range}):null,[data,prefs.range])
  const available=prefs.order.filter(id=>!prefs.hidden.includes(id))
  const visible=available.filter(id=>filter==='Все'||WIDGETS.find(w=>w.id===id)?.group===filter)

  function updateVisibility(id:WidgetId) {
    const showing=prefs.hidden.includes(id)
    setPrefs(p=>({...p,hidden:showing?p.hidden.filter(item=>item!==id):[...p.hidden,id]}))
    if(showing){
      if(filter!=='Все'&&WIDGETS.find(w=>w.id===id)?.group!==filter)setFilter('Все')
    }
  }
  function move(id:WidgetId,step:-1|1){
    const from=visible.indexOf(id), other=visible[from+step]
    if(!other)return
    setPrefs(p=>{
      const order=[...p.order],a=order.indexOf(id),b=order.indexOf(other)
      ;[order[a],order[b]]=[order[b],order[a]]
      return {...p,order}
    })
  }
  function closeManage(){setManage(false)}
  function showAll(){if(filter!=='Все')setFilter('Все');else setManage(true)}

  if(!model || loadedKey!==key) return <View style={s.empty}>
    <Text style={s.emptyTitle}>{(loading || loadedKey!==key)?'Загружаем данные…':'Нет данных для аналитики'}</Text>
    <Text style={s.emptyText}>{(loading || loadedKey!==key)?'Считаем задачи и привычки':'Создайте задачи для аналитики'}</Text>
  </View>

  const bodies:Record<WidgetId,ReactNode>={
    activity:<ActivityChart series={model.activitySeries}/>,
    hours:<HourBars items={model.hourBarStats}/>,
    focus:<DirectionProgress model={model}/>,
    categories:<TypeStats items={model.taskTypeStats}/>,
    radar:!model.analyticsTasks.length&&!model.focusScore?<EmptyHint text="Добавьте задачи для сравнения"/>:<BalanceBars metrics={model.focusMetrics} score={model.focusScore}/>,
    habits:<HabitsWidget model={model}/>,
    habitToday:<HabitToday items={model.habitStats}/>,
    habitWeek:<HabitWeek model={model}/>,
    habitMix:<HabitMix items={model.habitMixItems}/>,
    habitTrend:<HabitTrend series={model.habitTrendSeries}/>,
    habitTop:<HabitTop model={model}/>,
    heatmap:<Heatmap days={model.heatmapDays}/>,
    tags:<TagStats items={model.tagStats}/>,
  }
  return <>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.scroll,s.withHeading,tabInset]} showsHorizontalScrollIndicator={false}>
      {heading?<View style={s.heading}>{heading}</View>:null}
      <PageBlock style={s.toolbar}>
        <View style={s.controls}>
          <LiquidButton surface="glass" highlight={filter!=='Все'} testID="analytics-filter-trigger" accessibilityRole="button" accessibilityLabel={'Фильтры: '+filter} accessibilityState={{expanded:filterOpen}} style={s.add} onPress={()=>setFilterOpen(true)}>
            <SlidersHorizontal size={19} color={filter==='Все'?palette.text:accent}/>
            {filter!=='Все'&&<View pointerEvents="none" style={[s.filterMark,{backgroundColor:accent}]}/>}
          </LiquidButton>
          <View style={s.fill}><AnalyticsSegments value={prefs.range} options={RANGES} label="Период аналитики" onChange={range=>setPrefs(p=>({...p,range}))}/></View>
          <LiquidButton surface="glass" accessibilityRole="button" accessibilityLabel="Добавить виджет" accessibilityState={{expanded:manage}} style={s.add} onPress={()=>setManage(true)}>
            <Plus size={20} color={palette.text}/>
          </LiquidButton>
        </View>
      </PageBlock>
      {visible.map((id,index)=>{
        const meta=WIDGETS.find(w=>w.id===id)!
        return <Fragment key={id}>
          <Widget order={index+1} title={meta.title} subtitle={meta.subtitle} icon={meta.icon} tone={FILTER_TONE(meta.group,palette,resolved==='dark')}
            aside={id==='activity'?model.activityTrend.label:id==='categories'?String(model.analyticsTasks.length):undefined} asideTone={id==='activity'?model.activityTrend.dir==='up'?accent:model.activityTrend.dir==='down'?palette.danger:palette.textSecondary:undefined}
            onHide={()=>updateVisibility(id)}
            onMoveUp={index>0?()=>move(id,-1):undefined} onMoveDown={index<visible.length-1?()=>move(id,1):undefined}>{bodies[id]}</Widget>
          {id==='habits'&&<Widget title="Пульс активности" subtitle="Активность за период" icon={Sparkles} tone={FILTER_TONE('Время',palette,resolved==='dark')} order={index+2}><ActivityPulse model={model}/></Widget>}
        </Fragment>
      })}
      {!visible.length&&<GlassCard style={s.emptyCard}>
        <Sparkles color={palette.textSecondary} size={26}/>
        <Text style={s.emptyTitle}>В этой категории нет виджетов</Text>
        <Text style={s.emptyText}>Выберите категорию или добавьте виджеты.</Text>
        <LiquidButton style={s.fullAction} onPress={showAll} accessibilityRole="button"><Text style={s.buttonText}>{filter==='Все'?'Добавить виджет':'Показать все'}</Text></LiquidButton>
      </GlassCard>}
    </ScrollView>



    {filterOpen&&<EditorSheet title="Фильтры" icon={<View style={s.sheetIcon}><SlidersHorizontal size={19} color={palette.textSecondary}/></View>} onClose={()=>setFilterOpen(false)} testID="analytics-filter-sheet">
      <View style={s.widgetList}>
        {FILTERS.map((group,index)=>{const Icon=FILTER_ICONS[index], selected=group===filter, tone=FILTER_TONE(group,palette,resolved==='dark'); return <MenuActionRow key={group} title={group} selected={selected} selectedColor={colorMix(tone,palette.surface,14)}
          icon={<View style={[s.filterIcon,{backgroundColor:colorMix(tone,palette.surface,15)}]}><Icon size={18} color={tone}/></View>}
          trailing={<View style={{flexDirection:'row',alignItems:'center',gap:space[2]}}><Text style={s.menuDescription}>{group==='Все'?available.length:available.filter(id=>WIDGETS.find(w=>w.id===id)?.group===group).length}</Text>{selected?<Check size={18} color={tone}/>:<View style={{width:18}}/>}</View>}
          onPress={()=>{setFilter(group);setFilterOpen(false)}} />})}
      </View>
    </EditorSheet>}

    {manage&&<EditorSheet title="Виджеты" icon={<View style={s.sheetIcon}><LayoutGrid size={18} color={palette.textSecondary}/></View>}
      onClose={closeManage} testID="analytics-widgets-menu"
      footer={<LiquidButton style={s.fullAction} accessibilityRole="button" onPress={closeManage}><Text style={s.buttonText}>Готово</Text></LiquidButton>}>
      <View style={s.widgetList}>
        {WIDGETS.map(item=>{
          const hidden=prefs.hidden.includes(item.id),Icon=item.icon
          return <MenuActionRow key={item.id} label={(hidden?'Показать':'Скрыть')+' виджет «'+item.title+'»'} title={item.title} subtitle={item.subtitle}
            icon={<View style={[s.filterIcon,{backgroundColor:colorMix(FILTER_TONE(item.group,palette,resolved==='dark'),palette.surface,15)}]}><Icon size={18} color={FILTER_TONE(item.group,palette,resolved==='dark')}/></View>}
            trailing={hidden?<Plus size={16} color={palette.text}/>:<Minus size={16} color={palette.textSecondary}/>} onPress={()=>updateVisibility(item.id)} />
        })}
      </View>
    </EditorSheet>}


  </>
}


function AnalyticsSegments<T extends string | number>({options,value,onChange,label}: {
  options:readonly {key:T;label:string}[];value:T;onChange:(value:T)=>void;label:string
}) {
  const {palette,accent}=useTheme()
  const {width}=useWindowDimensions()
  const s=useThemedStyles(createStyles)
  const items=options.map(option=><Pressable key={option.key} accessibilityRole="button" accessibilityLabel={option.label} accessibilityState={{selected:option.key===value}} onPress={()=>onChange(option.key)} style={[s.segmentButton,s.segmentEqual,option.key===value&&{backgroundColor:accent}]}>
    <Text numberOfLines={1} style={{color:option.key===value?inkFor(accent):palette.textSecondary,fontSize:width<=350?type.xs:type.sm,fontWeight:option.key===value?weight.semibold:weight.medium}}>{width<=350&&typeof option.key==='number'?option.key+' д':option.label}</Text>
  </Pressable>)
  return <GlassSurface variant="chrome" style={s.segmentTrack}><View style={s.segmentRow} accessibilityLabel={label}>{items}</View></GlassSurface>
}

const createStyles=(p:Palette)=>StyleSheet.create({
  scroll:{gap:space[3]},withHeading:{paddingTop:space[3]},heading:{marginBottom:space[1]},
  toolbar:{gap:space[2]},controls:{flexDirection:'row',alignItems:'center',gap:6},fill:{flex:1,minWidth:0},
  segmentTrack:{padding:3,borderRadius:radius.md,overflow:'visible'},
  segmentRow:{flexDirection:'row',flexGrow:1,gap:2,alignItems:'stretch'},segmentButton:{minHeight:42,borderRadius:radius.sm,justifyContent:'center',alignItems:'center',paddingHorizontal:2},segmentEqual:{flex:1,minWidth:0},
  add:{width:48,height:48,flexShrink:0,alignItems:'center',justifyContent:'center',borderRadius:radius.md},filterMark:{position:'absolute',right:9,top:9,width:6,height:6,borderRadius:radius.pill},filterRow:{flexDirection:'row',alignItems:'center',gap:space[2],minHeight:48,paddingHorizontal:space[2],borderRadius:radius.md},filterIcon:{width:34,height:34,borderRadius:radius.sm,justifyContent:'center',alignItems:'center'},
  fullAction:{minHeight:48,borderRadius:radius.md,alignItems:'center',justifyContent:'center',paddingHorizontal:space[4]},
  buttonText:{fontSize:type.sm,fontWeight:weight.semibold,color:p.text},empty:{flex:1,alignItems:'center',justifyContent:'center',padding:space[5],gap:space[2]},
  emptyCard:{gap:space[3],alignItems:'center',padding:space[5],backgroundColor:p.surface,borderRadius:radius.card,borderWidth:StyleSheet.hairlineWidth,borderColor:p.uiBorder},emptyTitle:{color:p.text,fontSize:type.md,fontWeight:weight.semibold,textAlign:'center'},emptyText:{color:p.textSecondary,fontSize:type.sm,textAlign:'center'},
  sheetIcon:{width:32,height:32,borderRadius:radius.xs,backgroundColor:p.surface2,alignItems:'center',justifyContent:'center'},widgetList:{gap:space[1]},menuRow:{flexDirection:'row',gap:space[2],alignItems:'center',paddingVertical:space[2],paddingHorizontal:space[3],minHeight:48,borderRadius:radius.md},
  menuTitle:{color:p.text,fontSize:type.sm,fontWeight:weight.medium,flexShrink:1},menuDescription:{color:p.textSecondary,fontSize:type.xs,marginTop:3,flexShrink:1},menuPressed:{backgroundColor:p.surface2},
})
