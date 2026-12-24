import { Alert } from '@/lib/alert'
import { nativeBoardAccessDenied } from '@/lib/boards'
import { GlassCard } from '@/components/ui/GlassCard'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native'
import UsersRound from 'lucide-react-native/icons/users-round'
import Inbox from 'lucide-react-native/icons/inbox'
import Search from 'lucide-react-native/icons/search'
import { PrimaryButton, SecondaryButton, Segmented, UserAvatar } from '@/components/friends/common'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { getSharedBoards, inviteFriendToBoard, type SharedBoardSummary } from '@/lib/boards'
import { acceptFriend, formatUserCode, removeFriend, requestFriend, searchUsers, type FriendshipItem, type PublicUser } from '@/lib/friends'
import { useTheme } from '@/lib/theme'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'

type TabKey = 'friends' | 'requests' | 'search'
type Mode = 'grid' | 'list'
type Props = { friends: FriendshipItem[]; pending: FriendshipItem[]; onChanged: () => void; mode?: Mode }

export function FriendsPanel({ friends, pending, onChanged, mode = 'grid' }: Props) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const [tab, setTab] = useState<TabKey>('friends')
  const [inviteTarget, setInviteTarget] = useState<PublicUser | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const taken = useMemo(() => new Set([...friends, ...pending].flatMap((item) => [item.user.id, item.user.code].filter(Boolean))), [friends, pending])
  const [searchCount, setSearchCount] = useState(0)
  async function mutate(id: string, operation: () => Promise<unknown>) {
    if (busy) return
    setBusy(id)
    setError('')
    try { await operation(); onChanged() }
    catch { setError('Не удалось обновить список. Повторите попытку.') }
    finally { setBusy('') }
  }
  function confirmRemove(item: FriendshipItem) {
    Alert.alert('Удалить из друзей?', item.user.name || 'Пользователь', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: () => void mutate(item.id, () => removeFriend(item.id)) },
    ])
  }
  const goSearch = () => setTab('search')
  return (
    <GlassCard order={1} style={styles.panel}>
      <View style={styles.header}>
        <View style={styles.headerIcon}><UsersRound size={18} color={palette.text} /></View>
        <Text style={styles.headerTitle}>Люди</Text>
        <Text style={styles.rowSubtitle}>{tab === 'requests' ? pending.length : tab === 'search' ? searchCount : friends.length}</Text>
      </View>
      <Segmented<TabKey> value={tab} onChange={(value) => { setTab(value); setError('') }}
        options={[{ key: 'friends', label: 'Друзья' }, { key: 'requests', label: 'Запросы' }, { key: 'search', label: 'Поиск' }]} />
      {!!error && <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>}
      {tab === 'friends' ? !friends.length
        ? <EmptyHint title="Нет друзей" icon="people" action="Найти человека" onAction={goSearch} />
        : <PageBlock style={[styles.list, mode === 'grid' && styles.grid]}>
            {friends.map((item) => <PersonCard key={item.id} user={item.user} subtitle="Друг" mode={mode}>
              <SecondaryButton label="Пригласить на доску" disabled={!!busy} onPress={() => setInviteTarget(item.user)} />
              <SecondaryButton label="Удалить" danger disabled={!!busy} busy={busy === item.id} onPress={() => confirmRemove(item)} />
            </PersonCard>)}
          </PageBlock>
        : tab === 'requests' ? !pending.length
          ? <EmptyHint title="Запросов нет" icon="inbox" action="Найти людей" onAction={goSearch} />
          : <PageBlock style={[styles.list, mode === 'grid' && styles.grid]}>
              {pending.map((item) => <PersonCard key={item.id} user={item.user} subtitle={item.direction === 'incoming' ? 'Входящий' : 'Исходящий'} mode={mode}>
                {item.direction === 'incoming' && <PrimaryButton label="Принять" disabled={!!busy} busy={busy === item.id}
                  onPress={() => void mutate(item.id, () => acceptFriend(item.id))} />}
                <SecondaryButton label={item.direction === 'incoming' ? 'Отклонить' : 'Отменить'} disabled={!!busy}
                  onPress={() => void mutate(item.id, () => removeFriend(item.id))} />
              </PersonCard>)}
            </PageBlock>
          : <SearchTab taken={taken} mode={mode} onChanged={onChanged} onCount={setSearchCount} />}
      {inviteTarget && <InviteToBoardModal friend={inviteTarget} onClose={() => setInviteTarget(null)} onInvited={onChanged} />}
    </GlassCard>
  )
}

function PersonCard({ user, subtitle, mode, children }: { user: PublicUser; subtitle: string; mode: Mode; children: ReactNode }) {
  const styles = useThemedStyles(createStyles)
  const grid = mode === 'grid'
  return <View style={[styles.person, grid && styles.personTile]}>
    <View style={[styles.personInfo, grid && styles.personInfoGrid]}>
      <UserAvatar name={user.name} avatar={user.avatar} size={grid ? 44 : 40} />
      <View style={[styles.rowMain, grid && styles.centerCopy]}>
        <Text style={[styles.rowTitle, grid && styles.centerText]} numberOfLines={1}>{user.name || 'Пользователь'}</Text>
        <Text style={[styles.rowSubtitle, grid && styles.centerText]} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
    <View style={styles.personActions}>{children}</View>
  </View>
}

function SearchTab({ taken, mode, onChanged, onCount }: {
  taken: Set<string>; mode: Mode; onChanged: () => void; onCount: (value: number) => void
}) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PublicUser[]>([])
  const [searched, setSearched] = useState(false)
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')
  const [addingId, setAddingId] = useState('')
  const request = useRef(0)
  const currentQuery = useRef('')
  useEffect(() => () => { request.current += 1 }, [])

  async function runSearch() {
    const input = query.trim()
    if (input.length < 2 || searching) return
    const id = ++request.current
    setSearching(true)
    setMessage('')
    try {
      const users = await searchUsers(input)
      if (id !== request.current || currentQuery.current.trim() !== input) return
      setResults(users)
      setSearched(true)
      onCount(users.length)
    } catch {
      if (id !== request.current) return
      setResults([])
      onCount(0)
      setMessage('Поиск временно недоступен')
    } finally { if (id === request.current) setSearching(false) }
  }
  async function add(user: PublicUser) {
    if (addingId) return
    setAddingId(user.id)
    try { await requestFriend(user.id); onChanged(); setMessage('Запрос отправлен') }
    catch { setMessage('Не удалось отправить запрос') }
    finally { setAddingId('') }
  }
  function inputChanged(value: string) {
    request.current += 1
    currentQuery.current = value
    setQuery(value)
    setResults([])
    setSearched(false)
    setMessage('')
    setSearching(false)
    onCount(0)
  }

  return <View style={styles.list}>
    <Text style={styles.rowSubtitle}>Поиск</Text>
    <TextInput value={query} onChangeText={inputChanged} placeholder="Имя, email или ID" accessibilityLabel="Поиск людей"
      placeholderTextColor={palette.textMuted} style={styles.searchInput} autoCapitalize="none" autoCorrect={false}
      maxLength={128} returnKeyType="search" onSubmitEditing={() => void runSearch()} />
    <SecondaryButton label="Найти" busy={searching} disabled={query.trim().length < 2} onPress={() => void runSearch()} />
    {!!message && <Text accessibilityRole="alert" style={styles.hint}>{message}</Text>}
    {searched && !results.length && !searching && <EmptyHint title="Никого не нашли" detail="Проверьте email или ID." icon="search" />}
    <View style={[styles.list, mode === 'grid' && styles.grid]}>
      {results.map((user) => {
        const exists = taken.has(user.id) || (!!user.code && taken.has(user.code))
        return <PersonCard key={user.id} user={user} subtitle={formatUserCode(user.code)} mode={mode}>
          <SecondaryButton label={exists ? 'Уже в списке' : 'Добавить'} disabled={exists || !!addingId}
            busy={addingId === user.id} onPress={() => void add(user)} />
        </PersonCard>
      })}
    </View>
  </View>
}

function InviteToBoardModal({
  friend,
  onClose,
  onInvited,
}: {
  friend: PublicUser;
  onClose: () => void;
  onInvited: () => void;
}) {
  const { palette } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [boards, setBoards] = useState<SharedBoardSummary[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const all = await getSharedBoards();
        setBoards(all.filter((board) => board.role === 'owner'));
      } catch {
        setBoards([]);
        setError('Не удалось загрузить доски');
      }
    })();
  }, []);

  const invite = (board: SharedBoardSummary) => {
    setBusyId(board.id);
    void (async () => {
      try {
        await inviteFriendToBoard(board.id, friend.id);
        onInvited();
        onClose();
      } catch (err) {
        const text = err instanceof Error ? err.message : '';
        setBusyId(null);
        if (nativeBoardAccessDenied(err)) setError('Приглашение сейчас недоступно для аккаунта.');
        else if (/not friends/i.test(text)) setError('Сначала добавьте человека в друзья');
        else if (/forbidden/i.test(text)) setError('Приглашать может только владелец доски');
        else if (/not found/i.test(text)) setError('Пользователь не найден');
        else setError('Не удалось пригласить на доску');
      }
    })();
  };

  return (
    <EditorSheet testID="cof-shared-sheet" title={`Пригласить ${friend.name || 'друга'}`} icon={<UsersRound size={18} color={palette.textSecondary} />} onClose={onClose}>
      {boards === null ? (
        <ActivityIndicator color={palette.textSecondary} style={styles.spinner} />
      ) : boards.length === 0 ? (
        <Text style={styles.hint}>
          Откройте доступ к доске, чтобы пригласить друга.
        </Text>
      ) : (
        boards.map((board) => (
          <View key={board.id} style={styles.inviteRow}>
            <View style={styles.rowMain}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {board.name}
              </Text>
              <Text style={styles.rowSubtitle}>Владелец: вы</Text>
            </View>
            <SecondaryButton
              label="Пригласить"
              busy={busyId === board.id}
              disabled={busyId !== null}
              onPress={() => invite(board)}
            />
          </View>
        ))
      )}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </EditorSheet>
  );
}

function EmptyHint({ title, detail, icon, action, onAction }: {
  title: string; detail?: string; icon: 'people' | 'inbox' | 'search'; action?: string; onAction?: () => void
}) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const Icon = icon === 'people' ? UsersRound : icon === 'inbox' ? Inbox : Search
  return <View style={styles.emptyBox}>
    <Icon size={28} color={palette.textMuted} />
    <Text style={styles.rowTitle}>{title}</Text>
    {!!detail && <Text style={styles.hint}>{detail}</Text>}
    {!!action && onAction && <SecondaryButton label={action} onPress={onAction} />}
  </View>
}


const createStyles = (palette: Palette) => StyleSheet.create({
  panel: { gap: space[3] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headerTitle: { flex: 1, color: palette.text, fontSize: type.xl, fontWeight: weight.bold },
  headerIcon: { width: 36, height: 36, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface2 },
  list: { gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  person: { backgroundColor: palette.surface2, borderRadius: radius.card - space[4], paddingHorizontal: space[3], paddingVertical: space[4], gap: space[2], minWidth: 0 },
  personTile: { width: '48%', flexGrow: 1, paddingTop: space[4] },
  personInfo: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  personInfoGrid: { flexDirection: 'column', justifyContent: 'center' },
  centerCopy: { alignItems: 'center', flex: 0, width: '100%' },
  centerText: { maxWidth: '100%', textAlign: 'center' },
  personActions: { gap: space[1] },
  rowMain: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' },
  rowTitle: { color: palette.text, fontSize: type.md, fontWeight: weight.semibold },
  rowSubtitle: { color: palette.textSecondary, fontSize: type.xs },
  searchInput: { borderColor: palette.uiBorder, borderRadius: radius.pill, borderWidth: 1, color: palette.text, fontSize: type.md,
    minHeight: 48, paddingHorizontal: space[3] },
  spinner: { paddingVertical: space[2] },
  hint: { color: palette.textSecondary, fontSize: type.sm, textAlign: 'center', lineHeight: 20 },
  errorText: { color: palette.danger, fontSize: type.sm, textAlign: 'center' },
  emptyBox: { alignItems: 'center', gap: space[2], paddingVertical: space[5] },
  inviteRow: { alignItems: 'center', backgroundColor: palette.surface2, borderRadius: radius.card - space[4],
    flexDirection: 'row', gap: space[3], padding: space[3] },
})
