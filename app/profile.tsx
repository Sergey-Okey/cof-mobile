import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Clipboard from 'expo-clipboard'
import * as ImagePicker from 'expo-image-picker'
import {
  Archive, Award, BookCheck, CalendarCheck, CalendarDays, CalendarHeart, CalendarRange,
  Camera, Check, ChevronDown, Compass, Copy, Crown, Flag, FlagTriangleRight, Flame, Gauge, Gem,
  GitBranch, Grid3X3, Heart, Layers, ListChecks, ListTodo, Medal, Mountain, Pencil,
  Rocket, Route, ShieldCheck, Sparkles, SquareCheckBig, Star, Sunrise, Target, Telescope,
  Timer, Trophy, Zap, type LucideIcon,
} from 'lucide-react-native'
import { EditorActions, EditorField } from '@/components/forms/EditorControls'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { WorkspaceGate } from '@/components/auth/WorkspaceGate'
import { BackHeader, BACK_HEADER_HEIGHT } from '@/components/ui/BackHeader'
import { GlassCard } from '@/components/ui/GlassCard'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { PageBlock, ProgressFill } from '@/components/ui/WorkspaceMotion'
import { Screen } from '@/components/ui/Screen'
import { SheetModal, UserAvatar } from '@/components/friends/common'
import { radius, space, type, weight } from '@/constants/theme'
import { ApiError } from '@/lib/api'
import { validateName, validateEmail } from '@/lib/auth'
import { LOCAL_DEV_ENABLED } from '@/lib/devMode'
import { dateKey, plural } from '@/lib/product'
import { getSheetPlacement } from '@/lib/sheetPlacement'
import { groupProfileBadges, profileHeatmap, profileMetrics, type ProfileBadge } from '@/lib/profileMetrics'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'

const BADGE_ICONS: Record<string, LucideIcon> = {
  lvl1: Zap, lvl3: Gauge, lvl5: Trophy, lvl8: Crown, tasks10: SquareCheckBig, tasks25: Target,
  tasks50: Rocket, tasks100: Star, silver: Medal, gold: Award, platinum: Gem, today: CalendarDays,
  week: CalendarRange, year: Sparkles, 'habit-day': Heart, habits3: Layers, branch1: GitBranch,
  branch3: Compass, stage: Flag, streak3: Sunrise, streak7: Flame, archive: Archive,
  'year-horizon': Telescope, lvl15: Mountain, tasks250: BookCheck, tasks500: ListChecks,
  streak14: CalendarCheck, stages25: FlagTriangleRight, activeDays30: CalendarHeart,
  stages10: Route, branches10: ListTodo, league10000: ShieldCheck, habits7: Timer,
}

export default function ProfileScreen() {
  return <WorkspaceGate><Profile /></WorkspaceGate>
}

function Profile() {
  const { user, devMode, updateProfile } = useSession()
  const { data, applyPatch } = useWorkspace()
  const { palette, accent } = useTheme()
  const { bottom } = useSafeAreaInsets()
  const { height: windowHeight, width: windowWidth } = useWindowDimensions()
  const [draftState, setDraft] = useState<{ name: string; email: string; bio: string; avatar: string } | null>(null)
  const [draftOwner, setDraftOwner] = useState('')
  const identity = devMode && LOCAL_DEV_ENABLED ? 'local-dev' : user?.id || ''
  const canEdit = Boolean(identity && (devMode ? LOCAL_DEV_ENABLED && data : user))
  const draft = draftOwner === identity ? draftState : null
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [badge, setBadge] = useState<ProfileBadge | null>(null)
  const [badgePlacement, setBadgePlacement] = useState<'top' | 'bottom'>('bottom')
  const [badgeWidth, setBadgeWidth] = useState(0)
  const [heatWidth, setHeatWidth] = useState(0)
  const [heatOffset, setHeatOffset] = useState(0)
  const [day, setDay] = useState('')
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [failedAvatar, setFailedAvatar] = useState('')
  const heatScroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const positionedHeat = useRef(false)
  const base = data?.user?.profile
  const localAvatar = base?.avatar && /^data:image\/(?:png|jpeg|webp);base64,/i.test(base.avatar) ? base.avatar : ''
  const account = devMode && LOCAL_DEV_ENABLED ? {
    name: base?.name || 'Разработчик',
    bio: base?.bio ?? '',
    email: base?.email || '',
    avatar: localAvatar,
  } : {
    name: user?.name || base?.name || 'Гость',
    bio: user?.bio ?? base?.bio ?? '',
    email: user?.email || base?.email || '',
    avatar: user?.avatar ?? base?.avatar ?? '',
  }
  // Uncommitted changes stay exclusively inside the editor.
  const profile = account
  const stackInfo = windowWidth < 360 || profile.bio.trim().length > 72
  const code = [user?.code, user?.id].find(item => item && /^\d{6,12}$/.test(item))
  const activity = useMemo(() => profileMetrics(data), [data])
  const todayKey = dateKey(new Date())
  const heat = useMemo(() => profileHeatmap(activity.cells, todayKey, heatWidth), [activity.cells, todayKey, heatWidth])
  const groups = useMemo(() => groupProfileBadges(activity.badges), [activity.badges])
  const initial = profile.name.trim().slice(0, 1).toUpperCase() || 'Г'
  const validAvatar = profile.avatar && failedAvatar !== profile.avatar && /^(https:\/\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(profile.avatar)
  const earned = activity.badges.filter(item => item.earned).length
  const badgeCols = Math.max(1, Math.floor((badgeWidth + space[2]) / (145 + space[2])))
  const badgeCardWidth = badgeWidth > 0 ? Math.floor((badgeWidth - (badgeCols - 1) * space[2]) / badgeCols) : undefined
  const unit = plural(activity.yearTotal, 'выполнение', 'выполнения', 'выполнений')
  const text = { color: palette.text }
  const muted = { color: palette.textSecondary }
  const levels = [0, 0.25, 0.45, 0.68, 1]
  function renderHeat(level: number) {
    return { backgroundColor: level ? accent : palette.surface3, opacity: level ? levels[level] : 1 }
  }

  function openEditor() {
    if (!canEdit || busy || picking) return
    setError('')
    setDraftOwner(identity)
    setDraft(account)
  }

  function closeEditor() {
    if (busy || picking) return
    setDraft(null)
    setError('')
  }

  async function pickPhoto() {
    if (!draft || !canEdit || busy || picking) return
    setPicking(true)
    setError('')
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true,
        aspect: [1, 1], quality: 0.5, base64: true, exif: false })
      if (result.canceled) return
      const asset = result.assets[0]
      if (!asset?.base64) return setError('Не удалось обработать фото.')
      // The API request is limited to 1 MiB, including the base64 body.
      if (asset.base64.length > 850_000) return setError('Выберите фото меньшего размера.')
      setDraft(current => current ? { ...current, avatar: 'data:image/jpeg;base64,' + asset.base64 } : current)
    } catch { setError('Не удалось открыть фото.') } finally { setPicking(false) }
  }

  async function save() {
    if (!draft || !canEdit || busy || picking) return
    const invalid = validateName(draft.name) || (devMode && draft.email.trim() ? validateEmail(draft.email) : '')
    if (invalid) return setError(invalid)
    setBusy(true)
    setError('')
    try {
      if (devMode && LOCAL_DEV_ENABLED) {
        const profile = { name: draft.name.trim(), email: draft.email.trim().toLowerCase(), bio: draft.bio.trim(), avatar: draft.avatar }
        await applyPatch(current => ({
          ...current,
          user: { ...(current.user ?? {}), profile: { ...(current.user?.profile ?? {}), ...profile } },
        }))
      } else {
        await updateProfile({
          name: draft.name.trim(), email: account.email.trim().toLowerCase(), bio: draft.bio.trim(),
          ...(draft.avatar !== account.avatar ? { avatar: draft.avatar } : {}),
        })
      }
      setDraft(null)
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0
      setError(status === 401 ? 'Сессия истекла. Войдите в аккаунт снова.' : 'Не удалось сохранить профиль. Попробуйте ещё раз.')
    } finally { setBusy(false) }
  }
  return (
    <Screen swipeBack>
      <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.stack, { paddingTop: BACK_HEADER_HEIGHT, paddingBottom: bottom + space[5] }]} showsHorizontalScrollIndicator={false}>
        <PageBlock order={0} style={styles.intro}>
          <LiquidButton testID="cof-profile-square-avatar" surface="plain" style={[styles.avatarButton, { backgroundColor: palette.surface2 }]} accessibilityRole="button"
            accessibilityLabel="Редактировать фото профиля" disabled={!canEdit || busy || picking} onPress={openEditor}>
            {validAvatar
              ? <Image source={{ uri: profile.avatar }} resizeMode="cover" style={{ width: '100%', height: '100%' }} onError={() => setFailedAvatar(profile.avatar)} />
              : <Text style={[styles.avatarInitial, text]}>{initial}</Text>}
            {canEdit && <View style={[styles.camera, { backgroundColor: palette.surface2 }]}>
              <Camera size={17} color={palette.text} />
            </View>}
          </LiquidButton>
          <View style={styles.infoGrid}>
            <GlassSurface variant="panel" style={styles.infoCard} testID="cof-profile-identity-card">
              <View style={styles.infoText}>
                <Text style={[styles.name, text]}>{profile.name || 'Без имени'}</Text>
                {!!profile.email && <Text style={[styles.infoDetail, muted]} selectable>{profile.email}</Text>}
              </View>
              {canEdit && <LiquidButton surface="neutral" style={styles.infoAction}
                onPress={openEditor} disabled={busy || picking} accessibilityRole="button"
                accessibilityLabel="Изменить профиль" testID="cof-profile-edit-button">
                <Pencil size={18} color={palette.text} />
              </LiquidButton>}
            </GlassSurface>
            {(!!profile.bio.trim() || !!code) && <View style={[styles.infoPair, stackInfo && styles.infoPairColumn]}>
              {!!profile.bio.trim() && <GlassSurface variant="panel" style={[styles.infoCard, !stackInfo && styles.secondaryCard]}>
                <View style={styles.infoText}>
                  <Text style={[styles.infoLabel, muted]}>О себе</Text>
                  <Text style={[styles.infoValue, text]}>{profile.bio.trim()}</Text>
                </View>
              </GlassSurface>}
              {!!code && <GlassSurface variant="panel" style={[styles.infoCard, !stackInfo && styles.secondaryCard]} testID="cof-profile-code-card">
                <View style={styles.infoText}>
                  <Text style={[styles.infoLabel, muted]}>{copied ? 'Скопировано' : 'ID'}</Text>
                  <Text style={[styles.idText, text]}>{code.replace(/(\d{4})(?=\d)/g, '$1 ')}</Text>
                </View>
                <LiquidButton surface="neutral" style={styles.infoAction} accessibilityRole="button"
                  accessibilityLabel="Скопировать ID" onPress={async () => {
                    try { setCopied(await Clipboard.setStringAsync(code)) } catch { setError('Не удалось скопировать ID') }
                  }}>
                  {copied ? <Check size={18} color={palette.success} /> : <Copy size={18} color={palette.textSecondary} />}
                </LiquidButton>
              </GlassSurface>}
            </View>}
          </View>
        </PageBlock>
        {!draft && !!error && <Text accessibilityRole="alert" style={[styles.center, { color: palette.danger }]}>{error}</Text>}
        <GlassCard order={2} style={styles.widgets}>
          <View style={styles.stack}>
            <View style={styles.widgetHead}>
              <View style={[styles.widgetIcon, { backgroundColor: palette.surface2 }]}><Grid3X3 size={18} color={palette.text} /></View>
              <View style={styles.flex}>
                <Text style={[styles.heading, text]}>{activity.yearTotal.toLocaleString('ru-RU')} {unit} за год</Text>
                <Text style={muted}>Выполнения по дням</Text>
              </View>
            </View>
            <Text style={[styles.aside, muted]}>{activity.year} · {heat.weeks.length} нед.</Text>
            <View style={styles.heatRow}>
              <View style={styles.weekLabels}>
                {['Вс','Пн','Вт','Ср','Чт','Пт','Сб'].map(label => <Text key={label} style={[styles.weekLabel, muted, { height: heat.size }]}>{label}</Text>)}
              </View>
              <ScrollView horizontal ref={heatScroll} testID="cof-profile-heatmap" style={styles.flex}
                accessibilityLabel="График активности за год" showsHorizontalScrollIndicator={false}
                scrollEventThrottle={32} onScroll={event => setHeatOffset(Math.round(event.nativeEvent.contentOffset.x))}
                onLayout={event => {
                  const width = Math.floor(event.nativeEvent.layout.width)
                  if (width > 0) setHeatWidth(width)
                }}
                onContentSizeChange={() => {
                  if (!heatWidth || positionedHeat.current) return
                  positionedHeat.current = true
                  setHeatOffset(heat.initialOffset)
                  heatScroll.current?.scrollTo({ x: heat.initialOffset, animated: false })
                }} showsVerticalScrollIndicator={false}>
                {heatWidth > 0 && <View style={{ width: heat.contentWidth }}>
                  <View style={styles.months}>
                    {heat.weeks.map((week, index) => {
                      const month = week.find(cell => cell.month)?.month
                      const monthX = index * heat.step
                      const within = monthX >= heatOffset && monthX + 30 <= heatOffset + heatWidth
                      return month && within ? <Text key={index} numberOfLines={1} style={[styles.month, muted,
                        { left: index * heat.step }]}>{month}</Text> : null
                    })}
                  </View>
                  <View style={{ flexDirection: 'row', gap: heat.gap }}>
                    {heat.weeks.map((week, index) => <View key={index} style={{ gap: heat.gap }}>
                      {week.map(cell => cell.key.startsWith('blank') ? <View key={cell.key} style={{ width: heat.size, height: heat.size }} /> :
                        <Pressable key={cell.key} testID={'profile-heat-' + cell.key}
                          style={[{ width: heat.size, height: heat.size, borderRadius: 3 }, renderHeat(cell.level),
                            cell.key === todayKey && { borderWidth: 1, borderColor: palette.text, opacity: 1 }]}
                          accessibilityRole="button" accessibilityLabel={cell.key + ', выполнено ' + cell.count}
                          onPress={() => setDay(cell.key + ' · ' + cell.count)} />)}
                    </View>)}
                  </View>
                </View>}
              </ScrollView>
            </View>
            {!!day && <Text style={[styles.center, muted]}>{day}</Text>}
            <View style={styles.legend}>
              <Text style={muted}>Меньше</Text>
              {levels.map((_, index) => <View key={index} style={[styles.legendDot, renderHeat(index)]} />)}
              <Text style={muted}>Больше</Text>
            </View>
          </View>
        </GlassCard>
        <GlassCard order={3} style={styles.widgets}>
          <View style={styles.stack}>
            <View style={styles.widgetHead}>
              <View style={[styles.widgetIcon, { backgroundColor: palette.surface2 }]}><Award size={18} color={palette.text} /></View>
              <View style={styles.flex}>
                <Text style={[styles.heading, text]}>Достижения</Text>
                <Text style={muted}>Награды за ваш прогресс</Text>
              </View>
            </View>
            <Text style={[styles.aside, muted]}>{earned} из {activity.badges.length}</Text>
            <View style={styles.stack} onLayout={({ nativeEvent }) => setBadgeWidth(Math.floor(nativeEvent.layout.width))}>
              {groups.map(group => {
                const expanded = openGroup === group.id
                return <View key={group.id} style={styles.stack}>
                  <LiquidButton testID={'cof-achievement-group-' + group.id} surface="plain"
                    accessibilityRole="button" accessibilityLabel={group.title + ': ' + group.earned + ' из ' + group.items.length}
                    accessibilityState={{ expanded }} onPress={() => setOpenGroup(current => current === group.id ? null : group.id)}
                    style={[styles.groupRow, { backgroundColor: palette.surface2 }]}>
                    <Text style={[styles.flex, styles.groupTitle, text]}>{group.title}</Text>
                    <Text style={[styles.groupCount, muted]}>{group.earned} / {group.items.length}</Text>
                    <ChevronDown size={18} color={palette.textSecondary} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
                  </LiquidButton>
                  {expanded && <View testID={'cof-achievement-grid-' + group.id} style={styles.badgeGrid}>
                    {group.items.map(item => {
                      const Icon = BADGE_ICONS[item.id] || Trophy
                      return <LiquidButton key={item.id} testID={'cof-achievement-' + item.id} surface="plain"
                        style={({ pressed }) => [styles.badge, { backgroundColor: pressed ? palette.surface3 : palette.surface2, width: badgeCardWidth ?? '48%' }]}
                        accessibilityRole="button" accessibilityLabel={item.title + ': ' + (item.earned ? 'получено' : item.current + ' из ' + item.target)}
                        onPress={({ nativeEvent }) => { setBadgePlacement(getSheetPlacement(nativeEvent.pageY, windowHeight)); setBadge(item) }}>
                        <View style={[styles.medal, { backgroundColor: item.earned ? item.color + '33' : palette.surface3 }]}>
                          <Icon size={34} color={item.earned ? item.color : palette.textMuted} />
                          {item.earned && <View style={[styles.check, { backgroundColor: palette.surface }]}>
                            <Check size={14} color={palette.success} />
                          </View>}
                        </View>
                        <Text style={[styles.badgeTitle, text]} numberOfLines={2}>{item.title}</Text>
                        <Text style={[styles.badgeStatus, { color: item.earned ? palette.success : palette.textSecondary }]}>
                          {item.earned ? 'Получено' : item.current + ' из ' + item.target}
                        </Text>
                      </LiquidButton>
                    })}
                  </View>}
                </View>
              })}
            </View>
          </View>
        </GlassCard>
      </ScrollView>
      <BackHeader floating horizontalInset={Platform.OS === 'web' ? 0 : space[3]} title="Профиль" />
      {draft && <EditorSheet title="Редактирование профиля" icon={<Pencil size={18} color={palette.textSecondary} />}
        testID="cof-profile-editor" onClose={closeEditor} busy={busy || picking}
        footer={<EditorActions cancel={closeEditor} submit={() => void save()} title="Сохранить" disabled={picking} busy={busy} />}>
        <View style={styles.editorAvatar}>
          <LiquidButton surface="plain" style={styles.editorAvatarButton} accessibilityRole="button"
            accessibilityLabel="Сменить фото профиля" disabled={busy || picking} onPress={() => void pickPhoto()}>
            <UserAvatar name={draft.name} avatar={draft.avatar} size={76} />
            <View style={[styles.camera, { backgroundColor: palette.surface2 }]}>
              <Camera size={17} color={palette.text} />
            </View>
          </LiquidButton>
          <View style={styles.flex}>
            <LiquidButton surface="plain" style={styles.photoAction} accessibilityRole="button" disabled={busy || picking}
              onPress={() => void pickPhoto()}><Text style={text}>{picking ? 'Открываем фото…' : 'Сменить фото'}</Text></LiquidButton>
            {!!draft.avatar && <LiquidButton surface="plain" style={styles.photoAction} accessibilityRole="button" disabled={busy || picking}
              onPress={() => setDraft(current => current ? { ...current, avatar: '' } : current)}><Text style={muted}>Убрать фото</Text></LiquidButton>}
          </View>
        </View>
        <View style={styles.fieldGroup}>
          <Text style={muted}>Имя</Text>
          <EditorField value={draft.name} placeholder="Имя" accessibilityLabel="Имя" autoCapitalize="words" autoComplete="name" editable={!busy} maxLength={40}
            onChangeText={name => setDraft(current => current ? { ...current, name } : current)} />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={muted}>Электронная почта</Text>
          {devMode && LOCAL_DEV_ENABLED ? <>
            <EditorField value={draft.email} placeholder="Тестовый email" accessibilityLabel="Тестовый email"
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!busy}
              onChangeText={email => setDraft(current => current ? { ...current, email } : current)} />
            <Text style={[styles.fieldHint, muted]}>Только в локальном Dev-профиле.</Text>
          </> : <>
            <EditorField value={draft.email} placeholder="Электронная почта" accessibilityLabel="Электронная почта" editable={false} />
            <Text style={[styles.fieldHint, muted]}>Для смены почты требуется подтверждение.</Text>
          </>}
        </View>
        <View style={styles.fieldGroup}>
          <Text style={muted}>О себе</Text>
          <EditorField value={draft.bio} placeholder="Коротко о себе" accessibilityLabel="О себе" editable={!busy} multiline maxLength={240}
            onChangeText={bio => setDraft(current => current ? { ...current, bio } : current)} />
        </View>
        {!!error && <Text accessibilityRole="alert" style={[styles.center, { color: palette.danger }]}>{error}</Text>}
      </EditorSheet>}
      {badge && <SheetModal title={badge.title} placement={badgePlacement} onClose={() => setBadge(null)}>
        <Text style={[styles.description, text]}>{badge.description}</Text>
        <View style={styles.row}><Text style={[styles.flex, { color: badge.earned ? palette.success : palette.textSecondary }]}>
          {badge.earned ? 'Получено' : 'В процессе'}</Text><Text style={text}>{badge.current} из {badge.target}</Text></View>
        <View style={[styles.progress, { backgroundColor: palette.surface2 }]} accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: badge.target, now: badge.current }}>
          <ProgressFill percent={badge.percent} style={[styles.progress, { backgroundColor: badge.color }]} />
        </View>
      </SheetModal>}
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: space[3] },
  intro: { alignItems: 'center', paddingTop: space[4], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 40 },
  name: { fontSize: type.lg, fontWeight: weight.bold, maxWidth: '100%', flexShrink: 1 },
  infoGrid: { alignSelf: 'stretch', gap: space[2] },
  infoPair: { flexDirection: 'row', gap: space[2], alignItems: 'stretch' },
  infoPairColumn: { flexDirection: 'column' },
  infoCard: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, gap: space[2], padding: space[3], minHeight: 68 },
  secondaryCard: { flex: 1, minWidth: 0 },
  infoText: { flex: 1, minWidth: 0, gap: space[1] },
  infoLabel: { fontSize: type.xs, fontWeight: weight.medium },
  infoDetail: { fontSize: type.sm, lineHeight: 19 },
  infoValue: { fontSize: type.sm, lineHeight: 19, fontWeight: weight.medium },
  infoAction: { flexShrink: 0, width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: type.lg, fontWeight: weight.semibold },
  center: { textAlign: 'center', maxWidth: '100%', fontSize: type.sm, lineHeight: 20 },
  avatarButton: { width: '100%', aspectRatio: 1, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarInitial: { fontSize: 136, fontWeight: weight.semibold },
  camera: { position: 'absolute', right: 12, bottom: 12, borderRadius: radius.pill,
    width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  editorAvatar: { flexDirection: 'row', gap: space[3], alignItems: 'center' },
  editorAvatarButton: { width: 84, height: 84, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  photoAction: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: space[2], borderRadius: radius.sm },
  fieldGroup: { gap: space[1] },
  fieldHint: { fontSize: type.xs, lineHeight: 18 },
  idText: { fontSize: type.sm, fontWeight: weight.semibold, fontVariant: ['tabular-nums'], flexShrink: 1 },
  widgets: { borderRadius: radius.card, gap: space[4], padding: space[5] },
  widgetHead: { flexDirection: 'row', gap: space[3], alignItems: 'center' },
  widgetIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  aside: { alignSelf: 'flex-end', fontSize: type.xs },
  months: { position: 'relative', height: 18 },
  month: { position: 'absolute', top: 0, fontSize: 12 },
  heatRow: { flexDirection: 'row', gap: 6 },
  weekLabels: { paddingTop: 18, gap: 4 },
  weekLabel: { fontSize: 10, textAlign: 'right', lineHeight: 14 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[1], justifyContent: 'center', flexWrap: 'wrap' },
  legendDot: { width: 14, height: 14, borderRadius: 3 },
  groupCount: { fontSize: type.xs, fontVariant: ['tabular-nums'] },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 56, padding: space[3], borderRadius: radius.md },
  groupTitle: { fontSize: type.md, fontWeight: weight.semibold },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  badge: { flexGrow: 0, flexShrink: 0, minHeight: 150, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2], paddingVertical: space[3], gap: space[1] },
  badgeTitle: { fontSize: type.sm, fontWeight: weight.semibold, textAlign: 'center' },
  badgeStatus: { fontSize: type.xs, borderRadius: radius.pill, overflow: 'hidden', paddingHorizontal: space[2], paddingVertical: 2 },
  medal: { position: 'relative', borderRadius: radius.md - space[2], width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  description: { fontSize: type.md, lineHeight: 22 },
  progress: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
})
