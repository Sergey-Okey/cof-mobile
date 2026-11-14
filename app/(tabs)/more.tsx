import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, space, type, weight } from '@/constants/theme';
import { useSession } from '@/lib/session';

const rows = [
  { icon: 'bell.fill', title: 'Уведомления', hint: 'Напоминания и пуши' },
  { icon: 'paintbrush.fill', title: 'Оформление', hint: 'Тема и акцент' },
  { icon: 'chart.bar.fill', title: 'Аналитика', hint: 'Прогресс и серии' },
  { icon: 'square.and.arrow.up', title: 'Экспорт данных', hint: 'Резервная копия' },
  { icon: 'info.circle.fill', title: 'О приложении', hint: 'Версия 1.0.0' },
];

export default function MoreScreen() {
  const { user, signOut } = useSession();
  const name = user?.name || 'Аккаунт';
  const email = user?.email || '';

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Ещё</Text>

        <Card style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.email}>{email}</Text>
          </View>
          <View style={styles.levelPill}>
            <Text style={styles.levelText}>COF</Text>
          </View>
        </Card>

        <View style={styles.list}>
          {rows.map((row) => (
            <Pressable key={row.title} style={styles.row}>
              <View style={styles.rowIcon}>
                <SymbolView
                  name={{ ios: row.icon, android: row.icon, web: row.icon } as never}
                  tintColor={colors.text}
                  size={18}
                />
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowHint}>{row.hint}</Text>
              </View>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as never}
                tintColor={colors.textSecondary}
                size={14}
              />
            </Pressable>
          ))}
        </View>

        <Pressable onPress={signOut} style={styles.logout}>
          <SymbolView
            name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' } as never}
            tintColor={colors.danger}
            size={16}
          />
          <Text style={styles.logoutText}>Выйти</Text>
        </Pressable>

        <Text style={styles.footer}>COF Board</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingTop: space[4],
    paddingBottom: space[8],
    gap: space[4],
  },
  title: {
    color: colors.text,
    fontSize: type['3xl'],
    fontWeight: weight.bold,
    letterSpacing: -0.8,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  avatar: {
    width: space[12],
    height: space[12],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.textInverse,
    fontSize: type.xl,
    fontWeight: weight.bold,
  },
  profileCopy: {
    flex: 1,
    gap: space[1],
  },
  name: {
    color: colors.text,
    fontSize: type.md,
    fontWeight: weight.semibold,
  },
  email: {
    color: colors.textSecondary,
    fontSize: type.sm,
  },
  levelPill: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  levelText: {
    color: colors.text,
    fontSize: type.xs,
    fontWeight: weight.semibold,
  },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.uiBorder,
  },
  rowIcon: {
    width: space[8],
    height: space[8],
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: {
    flex: 1,
    gap: space[1],
  },
  rowTitle: {
    color: colors.text,
    fontSize: type.sm,
    fontWeight: weight.semibold,
  },
  rowHint: {
    color: colors.textSecondary,
    fontSize: type.xs,
  },
  footer: {
    color: colors.textMuted,
    fontSize: type.xs,
    textAlign: 'center',
    marginTop: space[2],
  },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    minHeight: space[12],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
  },
  logoutText: {
    color: colors.danger,
    fontSize: type.sm,
    fontWeight: weight.semibold,
  },
});
