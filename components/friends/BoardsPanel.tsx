import { MenuActionRow } from '@/components/ui/MenuActionRow'
import { Alert } from '@/lib/alert'
import { GlassCard } from '@/components/ui/GlassCard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import Check from 'lucide-react-native/icons/check'
import { colorMix } from '@/components/timi/timiTheme'
import Ellipsis from 'lucide-react-native/icons/ellipsis'
import FolderOpen from 'lucide-react-native/icons/folder-open'
import Share2 from 'lucide-react-native/icons/share-2'
import LogOut from 'lucide-react-native/icons/log-out'
import PanelsTopLeft from 'lucide-react-native/icons/panels-top-left'
import RefreshCw from 'lucide-react-native/icons/refresh-cw'
import Search from 'lucide-react-native/icons/search'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { DisclosureIcon, PageBlock } from '@/components/ui/WorkspaceMotion'

import { PrimaryButton, SecondaryButton, UserAvatar } from '@/components/friends/common';
import { EditorSheet } from '@/components/forms/EditorSheet'
import { EditorActions, EditorButton, EditorField } from '@/components/forms/EditorControls'
import { radius, space, type, weight } from '@/constants/theme';
import {
  acceptInvite,
  deleteBoard,
  deleteInvite,
  getBoardMembers,
  getInvites,
  getSharedBoards,
  joinBoard,
  nativeBoardAccessDenied,
  removeMember,
  updateMemberRole,
  type BoardMember,
  type SharedBoardSummary,
} from '@/lib/boards';
import { useTheme } from '@/lib/theme';
import { AnchoredPopover, useMeasuredPopoverAnchor } from '@/components/ui/AnchoredPopover';
import { useThemedStyles, type Palette } from '@/lib/themedStyles';

type Props = {
  onChanged: () => void
  mode?: 'grid' | 'list'
  refreshRevision?: number
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Владелец', editor: 'Редактор', viewer: 'Просмотр', copy: 'Копия', member: 'Участник',
}
const ROLE_CHOICES: ('editor' | 'viewer' | 'copy')[] = ['editor', 'viewer', 'copy']

function confirmBoardAccess(board: SharedBoardSummary, onChanged: () => void, onClose?: () => void) {
  const owner = board.role === 'owner'
  Alert.alert(owner ? 'Закрыть доступ' : 'Покинуть доску',
    owner ? 'Доска «' + board.name + '» будет удалена для всех участников. Действие необратимо.'
      : 'Вы выйдете с доски «' + board.name + '».',
    [
      { text: 'Отмена', style: 'cancel' },
      { text: owner ? 'Удалить' : 'Выйти', style: 'destructive', onPress: () => {
        void deleteBoard(board.id).then(() => { onChanged(); onClose?.() }).catch(() => {
          Alert.alert('Ошибка', 'Не удалось закрыть доступ')
        })
      } },
    ],
  )
}
export function BoardsPanel({ onChanged, mode = 'grid', refreshRevision = 0 }: Props) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const [boards, setBoards] = useState<SharedBoardSummary[] | null>(null)
  const [invites, setInvites] = useState<SharedBoardSummary[]>([])
  const [joinOpen, setJoinOpen] = useState(false)
  const [manageBoard, setManageBoard] = useState<SharedBoardSummary | null>(null)
  const [query, setQuery] = useState('')
  const [mineOpen, setMineOpen] = useState(true)
  const [sharedOpen, setSharedOpen] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyInvite, setBusyInvite] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [all, incoming] = await Promise.all([getSharedBoards(), getInvites()])
      if (alive.current) {
        setBoards(all)
        setInvites(incoming)
        setError('')
      }
    } catch {
      if (alive.current) setError('Не удалось загрузить общие доски')
    } finally { if (alive.current) setLoading(false) }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0)
    return () => clearTimeout(timer)
  }, [reload, refreshRevision])

  const normalized = query.trim().toLocaleLowerCase('ru')
  const filtered = (boards || []).filter((item) => !normalized ||
    [item.name, item.ownerName].some((value) => value?.toLocaleLowerCase('ru').includes(normalized)))
  const mine = filtered.filter((board) => board.role === 'owner')
  const shared = filtered.filter((board) => board.role !== 'owner')
  const openBoard = (id: string) => {
    router.push({ pathname: '/board/[id]', params: { id } })
  }
  const changed = () => { void reload(); onChanged() }

  async function handleInvite(invite: SharedBoardSummary, accept: boolean) {
    if (busyInvite) return
    setBusyInvite(invite.id)
    try {
      if (accept) await acceptInvite(invite.id)
      else await deleteInvite(invite.id)
      changed()
    } catch (error) { Alert.alert('Ошибка', nativeBoardAccessDenied(error) ? 'Действие сейчас недоступно для аккаунта.' : accept ? 'Не удалось принять приглашение' : 'Не удалось отклонить приглашение') }
    finally { setBusyInvite(null) }
  }

  return (
    <View style={styles.panel}>
      {!!boards?.length && <View style={styles.searchBox}>
        <Search size={18} color={palette.textSecondary} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Доска или владелец"
          accessibilityLabel="Поиск по общим доскам" placeholderTextColor={palette.textMuted}
          style={styles.searchInput} autoCorrect={false} returnKeyType="search" />
      </View>}
      <GlassCard order={1} style={styles.panel}>
        <View style={styles.headerRow}>
          <View style={styles.sectionIcon}><PanelsTopLeft size={18} color={palette.text} /></View>
          <Text style={styles.headerTitle}>Общие доски</Text>
          <LiquidButton surface="plain" style={styles.iconButton} onPress={() => void reload()}
            disabled={loading} accessibilityRole="button" accessibilityLabel="Обновить список досок">
            {loading ? <ActivityIndicator size="small" color={palette.textSecondary} /> : <RefreshCw size={18} color={palette.textSecondary} />}
          </LiquidButton>
        </View>
        <SecondaryButton label="Ввести код" onPress={() => setJoinOpen(true)} />
        {!!error && <View style={styles.list}><Text style={styles.errorText}>{error}</Text>
          <SecondaryButton label="Повторить" busy={loading} onPress={() => void reload()} /></View>}
        {!!invites.length && <View style={styles.list}>
          <Text style={styles.sectionTitle}>Приглашения</Text>
          {invites.map((invite) => <View key={invite.id} style={styles.inviteCard}>
            <Text style={styles.rowTitle} numberOfLines={1}>{invite.name}</Text>
            <Text style={styles.rowSubtitle}>От {invite.ownerName || 'владельца'} · {ROLE_LABELS[invite.role] || invite.role}</Text>
            <View style={styles.actions}>
              <View style={styles.flex}><PrimaryButton label="Принять" busy={busyInvite === invite.id}
                disabled={busyInvite !== null} onPress={() => void handleInvite(invite, true)} /></View>
              <View style={styles.flex}><SecondaryButton label="Отклонить" disabled={busyInvite !== null}
                onPress={() => void handleInvite(invite, false)} /></View>
            </View>
          </View>)}
        </View>}
        {boards === null && !error ? <ActivityIndicator color={palette.textSecondary} accessibilityLabel="Загрузка общих досок" /> :
          !!filtered.length ? <>
            {!!mine.length && <BoardSection title="Мои доски" items={mine} open={mineOpen || !!normalized}
              queryActive={!!normalized} toggle={() => setMineOpen((value) => !value)} mode={mode}
              onOpen={openBoard} onManage={setManageBoard} onLeave={(board) => confirmBoardAccess(board, changed)} />}
            {!!shared.length && <BoardSection title="Поделились со мной" items={shared} open={sharedOpen || !!normalized}
              queryActive={!!normalized} toggle={() => setSharedOpen((value) => !value)} mode={mode}
              onOpen={openBoard} onManage={setManageBoard} onLeave={(board) => confirmBoardAccess(board, changed)} />}
          </> : !error && <View style={styles.empty}>
            <PanelsTopLeft size={28} color={palette.textMuted} />
            <Text style={styles.rowTitle}>{normalized ? 'Ничего не найдено' : 'Нет общих досок'}</Text>
            {!normalized && <Text style={styles.hint}>Поделитесь доской или введите код.</Text>}
          </View>}
      </GlassCard>
      {joinOpen && <JoinByCodeModal onClose={() => setJoinOpen(false)} onJoined={() => { setJoinOpen(false); changed() }} />}
      {manageBoard && <BoardManageModal board={manageBoard} onClose={() => setManageBoard(null)} onChanged={changed} />}
    </View>
  )
}

function BoardSection({ title, items, open, queryActive, toggle, mode, onOpen, onManage, onLeave }: {
  title: string; items: SharedBoardSummary[]; open: boolean; queryActive: boolean; toggle: () => void;
  mode: 'grid' | 'list'; onOpen: (id: string) => void; onManage: (board: SharedBoardSummary) => void; onLeave: (board: SharedBoardSummary) => void
}) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  return <View style={styles.list}>
    <LiquidButton surface="plain" style={styles.sectionToggle} onPress={toggle} disabled={queryActive}
      accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Text style={styles.sectionLabel}>{title}</Text>
      <Text style={styles.rowSubtitle}>{items.length}</Text>
      <DisclosureIcon open={open}><ChevronDown size={18} color={palette.textSecondary} /></DisclosureIcon>
    </LiquidButton>
    {open && <PageBlock style={[styles.list, mode === 'grid' && styles.grid]}>
      {items.map((board) => <BoardRow key={board.id} board={board} mode={mode} onOpen={() => onOpen(board.id)}
        onManage={() => onManage(board)} onLeave={() => onLeave(board)} />)}
    </PageBlock>}
  </View>
}

function BoardRow({ board, mode, onOpen, onManage, onLeave }: {
  board: SharedBoardSummary; mode: 'grid' | 'list'; onOpen: () => void; onManage: () => void; onLeave: () => void
}) {
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const grid = mode === 'grid'
  const { triggerRef, anchor, openFromPress, closeAnchor } = useMeasuredPopoverAnchor()
  const pendingAction = useRef<(() => void) | null>(null)
  const afterMenu = (action: () => void) => {
    if (Platform.OS === 'ios') { pendingAction.current = action; closeAnchor() }
    else { closeAnchor(); requestAnimationFrame(action) }
  }
  const marker = board.markerColor || palette.accent
  return <View style={[styles.boardCard, { backgroundColor: colorMix(marker, palette.surface2, 8) }, grid && styles.boardTile]}>
    <LiquidButton surface="plain" style={[styles.boardOpen, grid && styles.boardOpenGrid]}
      accessibilityRole="button" accessibilityLabel={'Открыть доску ' + board.name} onPress={onOpen}>
      <View style={[styles.boardMark, { backgroundColor: colorMix(marker, palette.surface2, 20) }]}>
        <PanelsTopLeft size={18} color={marker} />
      </View>
      <View style={[styles.rowMain, grid && styles.centerCopy]}>
        <Text style={[styles.rowTitle, grid && styles.centerText]} numberOfLines={1}>{board.name}</Text>
        {!!board.ownerName && board.role !== 'owner' && <Text style={styles.rowSubtitle} numberOfLines={1}>{board.ownerName}</Text>}
        <Text style={styles.roleBadge}>{ROLE_LABELS[board.role] || board.role}</Text>
      </View>
    </LiquidButton>
    <View ref={triggerRef} collapsable={false} style={grid && styles.tileMenu}>
      <LiquidButton surface="plain" style={styles.iconButton} onPress={(event) => openFromPress(event)}
        accessibilityRole="button" accessibilityLabel={'Действия для доски ' + board.name}>
        <Ellipsis size={18} color={palette.textSecondary} />
      </LiquidButton>
    </View>
    <AnchoredPopover anchor={anchor} onClose={closeAnchor} preferredWidth={248} alignment="end" onDismiss={() => { const action = pendingAction.current; pendingAction.current = null; action?.() }} testID={'shared-board-menu-' + board.id}>
      <MenuActionRow title="Открыть" icon={<FolderOpen size={18} color={palette.textSecondary} />} onPress={() => afterMenu(onOpen)} />
      {board.role === 'owner' && <MenuActionRow title="Управление доступом" icon={<Share2 size={18} color={palette.textSecondary} />} onPress={() => afterMenu(onManage)} />}
      <MenuActionRow title={board.role === 'owner' ? 'Закрыть доступ' : 'Покинуть доску'} icon={<LogOut size={18} color={palette.danger} />} danger onPress={() => afterMenu(onLeave)} />
    </AnchoredPopover>
  </View>
}

function JoinByCodeModal({ onClose, onJoined }: { onClose: () => void; onJoined: () => void }) {
  const { palette } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = () => {
    const trimmed = code.trim();
    if (busy || !trimmed) return;
    setBusy(true);
    setError('');
    void (async () => {
      try {
        await joinBoard(trimmed);
        onJoined();
      } catch (err) {
        const text = err instanceof Error ? err.message : '';
        if (nativeBoardAccessDenied(err)) setError('Присоединение сейчас недоступно для аккаунта.');
        else if (/not found/i.test(text)) setError('Код не найден');
        else if (/invalid/i.test(text)) setError('Некорректный код');
        else setError('Не удалось присоединиться');
        setBusy(false);
      }
    })();
  };

  return (
    <EditorSheet testID="cof-shared-sheet" title="Присоединиться" icon={<Share2 size={18} color={palette.textSecondary} />}
      busy={busy} onClose={onClose}
      footer={<EditorActions cancel={onClose} submit={submit} title="Присоединиться" busy={busy} disabled={!code.trim()} />}>
      <Text style={styles.fieldLabel}>Код приглашения <Text style={{ color: palette.danger }}>*</Text></Text>
      <EditorField value={code} onChangeText={(value) => setCode(value.toUpperCase())}
        accessibilityLabel="Код приглашения" placeholder="A1B2C3D4E5" maxLength={40}
        editable={!busy} autoCapitalize="characters" autoCorrect={false} multiline={false}
        returnKeyType="go" onSubmitEditing={() => { if (!busy && code.trim()) submit() }} />
      {error ? <Text style={styles.errorText} accessibilityRole="alert">{error}</Text> : null}
    </EditorSheet>
  );
}

function BoardManageModal({
  board,
  onClose,
  onChanged,
}: {
  board: SharedBoardSummary;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { palette } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [members, setMembers] = useState<BoardMember[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [roleMenu, setRoleMenu] = useState<string | null>(null);
  const [error, setError] = useState('');
  const isOwner = board.role === 'owner';

  useEffect(() => {
    void (async () => {
      try {
        const data = await getBoardMembers(board.id);
        setMembers(data.members);
      } catch {
        setMembers(null);
        setError('Не удалось загрузить участников');
      }
    })();
  }, [board.id]);

  const changeRole = async (member: BoardMember, role: 'editor' | 'viewer' | 'copy') => {
    if (busyId) return;
    if (member.role === role) { setRoleMenu(null); return; }
    setBusyId(member.userId);
    setError('');
    try {
      await updateMemberRole(board.id, member.userId, role);
      const data = await getBoardMembers(board.id);
      setMembers(data.members);
      setRoleMenu(null);
      onChanged();
    } catch (error) {
      setError(nativeBoardAccessDenied(error) ? 'Изменение роли сейчас недоступно для аккаунта.' : 'Не удалось сменить роль');
    } finally { setBusyId(null); }
  };

  const remove = (member: BoardMember) => {
    Alert.alert('Удалить участника', `${member.name || 'Участника'} убрать с доски?`, [
      { text: 'Отмена', style: 'cancel' as const },
      {
        text: 'Удалить',
        style: 'destructive' as const,
        onPress: () => {
          void (async () => {
            setBusyId(member.userId);
            try {
              await removeMember(board.id, member.userId);
              const data = await getBoardMembers(board.id);
              setMembers(data.members);
              onChanged();
            } catch {
              Alert.alert('Ошибка', 'Не удалось удалить участника');
            } finally {
              setBusyId(null);
            }
          })();
        },
      },
    ]);
  };

  const closeAccess = () => confirmBoardAccess(board, onChanged, onClose);

  return (
    <EditorSheet testID="cof-shared-sheet" formHeight={620} title={board.name} icon={<Share2 size={18} color={palette.textSecondary} />}
      onClose={onClose}
      footer={<View style={styles.editorFooter}><EditorButton danger onPress={closeAccess}>
        {isOwner ? 'Закрыть доступ' : 'Выйти с доски'}
      </EditorButton></View>}>
      {isOwner && board.inviteCode ? (
        <View style={styles.codeBox}>
          <View style={styles.rowMain}>
            <Text style={styles.sectionTitle}>Инвайт-код</Text>
            <Text style={styles.codeText}>{board.inviteCode}</Text>
          </View>
          <SecondaryButton
            label="Копировать"
            onPress={() => {
              void Clipboard.setStringAsync(board.inviteCode || '').then(ok => { if (ok) Alert.alert('Готово', 'Код скопирован'); else Alert.alert('Ошибка', 'Не удалось скопировать код') }).catch(() => Alert.alert('Ошибка', 'Не удалось скопировать код'));
            }}
          />
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Участники</Text>
      {members === null ? (
        <ActivityIndicator color={palette.textSecondary} style={styles.spinner} />
      ) : members.length === 0 ? (
        <Text style={styles.hintLeft}>Список недоступен.</Text>
      ) : (
        members.map((member) => {
          const memberIsOwner = member.role === 'owner';
          return (
            <View key={member.userId} style={styles.memberBlock}>
            <View style={styles.memberRow}>
              <UserAvatar name={member.name} avatar={member.avatar} size={32} />
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {member.name || 'Пользователь'}
                </Text>
                <Text style={styles.rowSubtitle}>{ROLE_LABELS[member.role] || member.role}</Text>
              </View>
              {isOwner && !memberIsOwner ? (
                <>
                  <Pressable
                    hitSlop={4}
                    style={styles.memberAction}
                    disabled={busyId !== null}
                    onPress={() => setRoleMenu(current => current === member.userId ? null : member.userId)}
                    accessibilityRole="button" accessibilityState={{ expanded: roleMenu === member.userId }}
                  >
                    <Text style={styles.rowActionTextPlain}>Роль</Text>
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    disabled={busyId !== null}
                    onPress={() => remove(member)}
                  >
                    <Text style={styles.rowRemove}>Убрать</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
            {roleMenu === member.userId && isOwner && !memberIsOwner && <View style={styles.roleOptions}>
              {ROLE_CHOICES.map(role => <MenuActionRow key={role} title={ROLE_LABELS[role]} disabled={busyId !== null} selected={role === member.role}
                selectedColor={colorMix(palette.accent, palette.surface2, 20)} trailing={role === member.role ? <Check size={16} color={palette.accent} /> : undefined} onPress={() => void changeRole(member, role)} />)}
            </View>}
            </View>
          );
        })
      )}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </EditorSheet>
  );
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    editorFooter: { flexDirection: 'row' },

    searchBox: { minHeight: 46, borderColor: palette.uiBorder, borderWidth: 1, borderRadius: radius.pill,
      flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], gap: space[2] },
    searchInput: { flex: 1, minWidth: 0, color: palette.text, fontSize: type.sm, minHeight: 44 },
    sectionIcon: { width: 36, height: 36, borderRadius: radius.xs, backgroundColor: palette.surface2, alignItems: 'center', justifyContent: 'center' },
    iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    sectionToggle: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44, paddingHorizontal: space[2] },
    sectionLabel: { flex: 1, color: palette.text, fontSize: type.sm, fontWeight: weight.semibold },
    flex: { flex: 1, minWidth: 0 },
    actions: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
    inviteCard: { backgroundColor: palette.surface2, borderRadius: radius.card - space[4], padding: space[3], gap: space[2] },
    empty: { alignItems: 'center', gap: space[2], paddingVertical: space[6] },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    boardCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: palette.surface2, borderRadius: radius.card - space[4], minWidth: 0 },
    boardTile: { position: 'relative', width: '48%', flexGrow: 1, minHeight: 152 },
    boardOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[2], padding: space[3], minHeight: 60 },
    boardOpenGrid: { flexDirection: 'column', justifyContent: 'center', paddingTop: space[7], alignItems: 'center' },
    boardMark: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: palette.surface3, alignItems: 'center', justifyContent: 'center' },
    centerCopy: { alignItems: 'center', width: '100%', flex: 0, minWidth: 0 },
    centerText: { textAlign: 'center', maxWidth: '100%' },
    roleBadge: { alignSelf: 'flex-start', borderRadius: radius.pill, overflow: 'hidden', backgroundColor: palette.surface2, color: palette.textSecondary, fontSize: type.xs, paddingHorizontal: space[2], paddingVertical: 2 },
    fieldLabel: { color: palette.text, fontSize: type.sm, fontWeight: weight.semibold },
    tileMenu: { position: 'absolute', top: space[1], right: space[1] },

    panel: {
      gap: space[4],
    },
    headerRow: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: space[3],
      justifyContent: 'space-between',
    },
    headerTitle: {
      flex: 1,
      flexShrink: 1,
      color: palette.text,
      fontSize: type.xl,
      fontWeight: weight.bold,
      letterSpacing: -0.3,
    },
    sectionTitle: {
      color: palette.textMuted,
      fontSize: type.xs,
      fontWeight: weight.semibold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    list: {
      gap: space[2],
    },
    rowCard: {
      alignItems: 'center',
      backgroundColor: palette.surface2,
      borderRadius: radius.card - space[4],
      flexDirection: 'row',
      gap: space[3],
      paddingHorizontal: space[3],
      paddingVertical: space[3],
    },
    boardDot: {
      borderRadius: radius.pill,
      height: 14,
      width: 14,
    },
    rowMain: {
      flex: 1, minWidth: 0,
      gap: 2,
      justifyContent: 'center',
    },
    rowTitle: {
      color: palette.text,
      fontSize: type.md,
      fontWeight: weight.semibold,
    },
    rowSubtitle: {
      color: palette.textMuted,
      fontSize: type.xs,
    },
    rowChevron: {
      color: palette.textMuted,
      fontSize: type.xl,
      lineHeight: 22,
    },
    rowAction: {
      backgroundColor: palette.uiBorder,
      borderRadius: radius.pill,
      justifyContent: 'center',
      minHeight: 36,
      paddingHorizontal: space[3],
    },
    rowActionAccept: {
      backgroundColor: palette.accent,
    },
    rowActionText: {
      color: palette.text,
      fontSize: type.xs,
      fontWeight: weight.semibold,
    },
    rowActionTextOn: {
      color: palette.textInverse,
    },
    rowActionTextPlain: {
      color: palette.text,
      fontSize: type.xs,
      fontWeight: weight.medium,
      paddingHorizontal: space[1],
    },
    rowRemove: {
      color: palette.danger,
      fontSize: type.xs,
      fontWeight: weight.medium,
      paddingHorizontal: space[1],
    },
    spinner: {
      paddingVertical: space[2],
    },
    hint: {
      color: palette.textSecondary,
      fontSize: type.sm,
      textAlign: 'center',
      lineHeight: 20,
    },
    hintLeft: {
      color: palette.textSecondary,
      fontSize: type.sm,
      lineHeight: 20,
    },
    errorText: {
      color: palette.danger,
      fontSize: type.xs,
    },
    input: {
      backgroundColor: palette.uiBorder,
      borderRadius: radius.pill,
      color: palette.text,
      fontSize: type.md,
      minHeight: 48,
      paddingHorizontal: space[3],
    },
    codeBox: {
      alignItems: 'center',
      backgroundColor: palette.uiBorder,
      borderRadius: radius.card - space[4],
      flexDirection: 'row',
      gap: space[3],
      padding: space[3],
    },
    codeText: {
      color: palette.text,
      fontSize: type.md,
      fontWeight: weight.semibold,
      marginTop: space[1],
    },
    memberBlock: { gap: space[1] },
    memberAction: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
    roleOptions: { backgroundColor: palette.surface2, borderRadius: radius.md, padding: space[1], gap: 2 },
    memberRow: {
      alignItems: 'center',
      backgroundColor: palette.uiBorder,
      borderRadius: radius.card - space[4],
      flexDirection: 'row',
      gap: space[3],
      paddingHorizontal: space[3],
      paddingVertical: space[2],
    },
  });
