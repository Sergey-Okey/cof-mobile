import { Redirect, Tabs } from 'expo-router';

import { AppTabBar } from '@/components/navigation/AppTabBar';
import { colors } from '@/constants/theme';
import { useSession } from '@/lib/session';

export default function TabLayout() {
  const { user, loading } = useSession();
  if (loading) return null;
  if (!user) return <Redirect href="/login" />;

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Задачи' }} />
      <Tabs.Screen name="boards" options={{ title: 'Доски' }} />
      <Tabs.Screen name="timi" options={{ title: 'Тими' }} />
      <Tabs.Screen name="more" options={{ title: 'Настройки' }} />
    </Tabs>
  );
}
