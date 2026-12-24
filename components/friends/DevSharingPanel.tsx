import { useState, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import PanelsTopLeft from 'lucide-react-native/icons/panels-top-left'
import Search from 'lucide-react-native/icons/search'
import UsersRound from 'lucide-react-native/icons/users-round'
import { GlassCard } from '@/components/ui/GlassCard'
import { GlassSegments } from '@/components/ui/GlassSegments'
import { EditorActions, EditorField } from '@/components/forms/EditorControls'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { PrimaryButton, SecondaryButton, UserAvatar } from '@/components/friends/common'
import { radius, space, type, weight } from '@/constants/theme'
import { LOCAL_DEV_ENABLED } from '@/lib/devMode'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import {
  createDevSharingState, DEV_BOARD_EXAMPLES, DEV_JOIN_CODE, DEV_PEOPLE,
  searchDevPeople, updateDevBoardAccess, updateDevMembership, updateDevRelation, type DevRole,
} from '@/lib/devSharing'

type Props = { tab: 'boards' | 'people'; mode: 'grid' | 'list' }
type PeopleTab = 'friends' | 'requests' | 'search'
type Sheet = { kind: 'join' } | { kind: 'access'; boardId: string } |
  { kind: 'invite'; personId: string } | { kind: 'preview'; boardId: string }

const ROLE_LABELS: Record<DevRole, string> = { editor: 'Редактор', viewer: 'Просмотр', copy: 'Копия' }
const ROLE_OPTIONS: readonly DevRole[] = ['editor', 'viewer', 'copy']

// This entry point is intentionally separate from the existing cloud panels.
// Their production API behavior and server permission checks stay untouched.
export function DevSharingPanel(props: Props) {
  const { devMode } = useSession()
  return LOCAL_DEV_ENABLED && devMode ? <LocalSharing {...props} /> : null
}
function LocalSharing({ tab, mode }: Props) {
  const { data } = useWorkspace()
  const { palette } = useTheme()
  const s = useThemedStyles(createStyles)
  const [state, setState] = useState(createDevSharingState)
  const [peopleTab, setPeopleTab] = useState<PeopleTab>('friends')
  const [boardQuery, setBoardQuery] = useState('')
  const [peopleQuery, setPeopleQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const ownBoards = (data?.branches?.boards ?? []).filter(board => !board.shared && (!board.role || board.role === 'owner'))
  const ownIds = ownBoards.map(board => board.id)
  const localFriends = DEV_PEOPLE.filter(person => state.relations[person.id] === 'friend')
  const requests = DEV_PEOPLE.filter(person => state.relations[person.id] === 'incoming' || state.relations[person.id] === 'outgoing')
  const query = boardQuery.trim().toLocaleLowerCase('ru')
  const filtered = (value: string) => !query || value.toLocaleLowerCase('ru').includes(query)
  const selectedBoard = sheet?.kind === 'access' ? ownBoards.find(board => board.id === sheet.boardId) : undefined
  const preview = sheet?.kind === 'preview' ? DEV_BOARD_EXAMPLES.find(board => board.id === sheet.boardId && state.joined.includes(board.id)) : undefined
  const selectedPerson = sheet?.kind === 'invite' ? localFriends.find(person => person.id === sheet.personId) : undefined
  function close() { setSheet(null); setCode(''); setError('') }
  function report(message: string) { setNotice(message) }
  function join() {
    if (code.trim().toUpperCase() !== DEV_JOIN_CODE) { setError('Для локальной проверки используйте код DEV-BOARD.'); return }
    setState(current => updateDevBoardAccess(current, 'dev-shared-read', 'join'))
    close(); report('Тестовая доска открыта для просмотра.')
  }
  function setRole(boardId: string, personId: string, role: DevRole | null) {
    setState(current => updateDevMembership(current, ownIds, boardId, personId, role))
  }
  function personAction(personId: string, action: 'request' | 'accept' | 'remove') {
    setState(current => updateDevRelation(current, personId, action))
    report(action === 'request' ? 'Локальный исходящий запрос. Ничего не отправлено.'
      : action === 'accept' ? 'Тестовый запрос принят локально.' : 'Тестовая запись удалена.')
  }
  function box(title: string, subtitle: string, icon: ReactNode, children: ReactNode) {
    return <View style={[s.card, mode === 'grid' && s.tile]}>
      <View style={[s.row, mode === 'grid' && s.column]}>
        {icon}
        <View style={[s.copy, mode === 'grid' && s.center]}>
          <Text style={[s.title, mode === 'grid' && s.centerText]} numberOfLines={2}>{title}</Text>
          <Text style={[s.secondary, mode === 'grid' && s.centerText]}>{subtitle}</Text>
        </View>
      </View>
      {children}
    </View>
  }
  return <GlassCard order={1} testID="cof-dev-sharing" style={s.panel}>
    <View style={s.row}>
      <View style={s.icon}>{tab === 'boards' ? <PanelsTopLeft size={18} color={palette.text} /> : <UsersRound size={18} color={palette.text} />}</View>
      <Text style={s.heading}>{tab === 'boards' ? 'Общие доски' : 'Люди'}</Text>
    </View>
    <Text style={s.secondary}>Dev · только локальные примеры. Запросы и приглашения не отправляются.</Text>
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.secondary}>{notice}</Text>}
    {tab === 'boards' ? <>
      <View style={s.row}>
        <Search size={18} color={palette.textSecondary} />
        <View style={s.copy}><EditorField value={boardQuery} onChangeText={setBoardQuery} placeholder="Доска или владелец"
          accessibilityLabel="Поиск по доскам" autoCorrect={false} returnKeyType="search" /></View>
      </View>
      <SecondaryButton label="Ввести код" onPress={() => setSheet({ kind: 'join' })} />
      {data === null && <ActivityIndicator accessibilityLabel="Загрузка локальных досок" color={palette.textSecondary} />}
      {ownBoards.some(board => filtered(board.name)) && <Text style={s.title}>Мои доски</Text>}
      <View style={[s.list, mode === 'grid' && s.grid]}>
        {ownBoards.filter(board => filtered(board.name)).map(board => <View key={board.id} style={mode === 'grid' ? s.gridCell : undefined}>
          {box(board.name, 'Владелец · локальная доска', <View style={s.icon}><PanelsTopLeft size={18} color={board.markerColor || palette.accent} /></View>, <>
            <SecondaryButton label="Открыть" onPress={() => router.push({ pathname: '/board/[id]', params: { id: board.id } })} />
            <SecondaryButton label="Доступ Dev" onPress={() => setSheet({ kind: 'access', boardId: board.id })} />
          </>)}
        </View>)}
      </View>
      {DEV_BOARD_EXAMPLES.some(board => state.pending.includes(board.id) && filtered(board.title + board.owner)) && <Text style={s.title}>Приглашения Dev</Text>}
      <View style={s.list}>
        {DEV_BOARD_EXAMPLES.filter(board => state.pending.includes(board.id) && filtered(board.title + board.owner)).map(board =>
          <View key={board.id} style={s.card}>
            <Text style={s.title}>{board.title}</Text><Text style={s.secondary}>Локальный пример · {board.owner} · просмотр</Text>
            <PrimaryButton label="Принять" onPress={() => setState(current => updateDevBoardAccess(current, board.id, 'accept'))} />
            <SecondaryButton label="Отклонить" onPress={() => setState(current => updateDevBoardAccess(current, board.id, 'decline'))} />
          </View>)}
      </View>
      <Text style={s.title}>Поделились со мной (Dev)</Text>
      <View style={[s.list, mode === 'grid' && s.grid]}>
        {DEV_BOARD_EXAMPLES.filter(board => state.joined.includes(board.id) && filtered(board.title + board.owner)).map(board =>
          <View key={board.id} style={mode === 'grid' ? s.gridCell : undefined}>
            {box(board.title, board.owner + ' · только просмотр', <View style={s.icon}><PanelsTopLeft size={18} color={palette.text} /></View>, <>
              <SecondaryButton label="Открыть" onPress={() => setSheet({ kind: 'preview', boardId: board.id })} />
              <SecondaryButton label="Покинуть" danger onPress={() => setState(current => updateDevBoardAccess(current, board.id, 'leave'))} />
            </>)}
          </View>)}
      </View>
      {!state.joined.length && <Text style={s.secondary}>Нет тестовых общих досок. Можно ввести код DEV-BOARD.</Text>}
    </> : <>
      <GlassSegments<PeopleTab> value={peopleTab} onChange={value => { setPeopleTab(value); setNotice('') }}
        options={[{ key: 'friends', label: 'Друзья' }, { key: 'requests', label: 'Запросы' }, { key: 'search', label: 'Поиск' }]} />
      {peopleTab === 'search' && <>
        <EditorField value={peopleQuery} onChangeText={value => { setPeopleQuery(value); setSearched('') }}
          accessibilityLabel="Поиск тестовых людей" placeholder="Имя или Dev ID" returnKeyType="search"
          onSubmitEditing={() => setSearched(peopleQuery.trim())} />
        <SecondaryButton label="Найти" disabled={peopleQuery.trim().length < 2}
          onPress={() => setSearched(peopleQuery.trim())} />
      </>}
      <View style={[s.list, mode === 'grid' && s.grid]}>
        {(peopleTab === 'friends' ? localFriends : peopleTab === 'requests' ? requests : searchDevPeople(searched)).map(person => {
          const status = state.relations[person.id]
          const label = status === 'friend' ? 'Тестовый друг' : status === 'incoming' ? 'Входящий Dev' : status === 'outgoing' ? 'Исходящий Dev' : person.code
          return <View key={person.id} style={mode === 'grid' ? s.gridCell : undefined}>
            {box(person.name, label, <UserAvatar name={person.name} />, <>
              {peopleTab === 'friends' ? <>
                <SecondaryButton label="Пригласить на доску" onPress={() => setSheet({ kind: 'invite', personId: person.id })} />
                <SecondaryButton label="Удалить" danger onPress={() => personAction(person.id, 'remove')} />
              </> : peopleTab === 'requests' ? <>
                {status === 'incoming' && <PrimaryButton label="Принять" onPress={() => personAction(person.id, 'accept')} />}
                <SecondaryButton label={status === 'incoming' ? 'Отклонить' : 'Отменить'} onPress={() => personAction(person.id, 'remove')} />
              </> : <SecondaryButton label={status ? 'Уже в списке' : 'Добавить'} disabled={!!status} onPress={() => personAction(person.id, 'request')} />}
            </>)}
          </View>
        })}
      </View>
      {peopleTab === 'friends' && !localFriends.length && <SecondaryButton label="Найти человека" onPress={() => setPeopleTab('search')} />}
      {peopleTab === 'requests' && !requests.length && <Text style={s.secondary}>Запросов нет.</Text>}
      {peopleTab === 'search' && searched && !searchDevPeople(searched).length && <Text style={s.secondary}>Совпадений в локальных примерах нет.</Text>}
    </>}
    {sheet?.kind === 'join' && <EditorSheet title="Ввести код (Dev)" onClose={close}
      footer={<EditorActions cancel={close} submit={join} title="Присоединиться" disabled={!code.trim()} />}>
      <Text style={s.secondary}>Работает только тестовый код DEV-BOARD.</Text>
      <EditorField value={code} onChangeText={setCode} placeholder="DEV-BOARD" autoCapitalize="characters" accessibilityLabel="Тестовый код" />
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    </EditorSheet>}
    {selectedBoard && <EditorSheet title="Доступ Dev" onClose={close}>
      <Text style={s.title}>{selectedBoard.name}</Text>
      <Text style={s.secondary}>Изменения здесь проверяют только локальную модель доступа.</Text>
      {DEV_PEOPLE.filter(person => state.relations[person.id] === 'friend' || !!state.memberships[selectedBoard.id]?.[person.id]).map(person => {
        const role = state.memberships[selectedBoard.id]?.[person.id]
        return <View key={person.id} style={s.card}>
          <View style={s.row}><UserAvatar name={person.name} /><Text style={s.title}>{person.name}</Text></View>
          {role ? <>
            <GlassSegments<DevRole> value={role} onChange={next => setRole(selectedBoard.id, person.id, next)}
              options={ROLE_OPTIONS.map(key => ({ key, label: ROLE_LABELS[key] }))} />
            <SecondaryButton label="Убрать доступ" danger onPress={() => setRole(selectedBoard.id, person.id, null)} />
          </> : <SecondaryButton label="Добавить локально" onPress={() => setRole(selectedBoard.id, person.id, 'viewer')} />}
        </View>
      })}
    </EditorSheet>}
    {selectedPerson && <EditorSheet title={'Пригласить ' + selectedPerson.name + ' (Dev)'} onClose={close}>
      <Text style={s.secondary}>Только локальное тестовое приглашение, без отправки.</Text>
      {ownBoards.map(board => <View key={board.id} style={s.card}>
        <Text style={s.title}>{board.name}</Text>
        <SecondaryButton label={state.memberships[board.id]?.[selectedPerson.id] ? 'Уже в локальном списке' : 'Пригласить локально'}
          disabled={!!state.memberships[board.id]?.[selectedPerson.id]} onPress={() => {
          setRole(board.id, selectedPerson.id, 'viewer'); close(); report('Тестовый участник добавлен локально. Ничего не отправлено.')
        }} />
      </View>)}
      {!ownBoards.length && <Text style={s.secondary}>Локальных досок пока нет.</Text>}
    </EditorSheet>}
    {preview && <EditorSheet title={preview.title} onClose={close}>
      <Text style={s.secondary}>Локальная тестовая доска · только просмотр</Text>
      {preview.tasks.map(task => <View key={task} style={s.card}><Text style={s.title}>{task}</Text></View>)}
    </EditorSheet>}
  </GlassCard>
}
const createStyles = (palette: Palette) => StyleSheet.create({
  panel: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  column: { flexDirection: 'column', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  center: { flex: 0, alignItems: 'center', width: '100%' },
  centerText: { textAlign: 'center' },
  icon: { width: 36, height: 36, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface2 },
  heading: { flex: 1, color: palette.text, fontSize: type.xl, fontWeight: weight.bold },
  title: { color: palette.text, fontSize: type.md, fontWeight: weight.semibold },
  secondary: { color: palette.textSecondary, fontSize: type.sm, lineHeight: 20 },
  error: { color: palette.danger, fontSize: type.sm },
  list: { gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { width: '48%', flexGrow: 1, minWidth: 0 },
  card: { backgroundColor: palette.surface2, borderRadius: radius.card - space[4], gap: space[2], padding: space[3], minWidth: 0 },
  tile: { paddingVertical: space[4] },
})
