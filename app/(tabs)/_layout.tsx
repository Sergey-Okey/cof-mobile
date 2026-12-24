import { Tabs } from 'expo-router'
import { View } from 'react-native'

import { WorkspaceGate } from '@/components/auth/WorkspaceGate'
import { AppHeader } from '@/components/navigation/AppHeader'
import { TabBarVisibilityProvider } from '@/components/navigation/TabBarVisibility'
import { AppTabBar } from '@/components/navigation/AppTabBar'
import { colors } from '@/constants/theme'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { TimiProvider } from '@/lib/timi'

export default function TabLayout() {
  const { devMode, user } = useSession()
  return <WorkspaceGate><TimiProvider key={devMode ? 'dev-local' : user?.id}><TabBarVisibilityProvider><AppTabs /></TabBarVisibilityProvider></TimiProvider></WorkspaceGate>
}

function AppTabs() {
  const { palette } = useTheme()
  // Шапка одна на весь шелл, как TheHeader в вебе: бренд, уведомления,
  // профиль не перемонтируются при смене вкладок. Экраны вкладок получают
  // safeTop={false} — верхний инсет уже закрыт этим SafeAreaView.
  return (
    <View collapsable={false}
      style={{ flex: 1, backgroundColor: palette.background }}
    >
      <AppHeader>
        <Tabs
          tabBar={(props) => <AppTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            tabBarShowLabel: false,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.textSecondary,
            // Isolate each tab's base canvas: inactive native/web scenes must
            // never show through the active one. Chrome remains fully transparent.
            sceneStyle: { backgroundColor: palette.background },
            // Нижний край и safe area рисует AppTabBar.
            tabBarStyle: { position: 'absolute' },
          }}
        >
          <Tabs.Screen name="board" options={{ title: 'Доска' }} />
          <Tabs.Screen name="index" options={{ title: 'Задачи' }} />
          <Tabs.Screen name="calendar" options={{ title: 'Календарь' }} />
          <Tabs.Screen name="friends" options={{ title: 'Общий доступ' }} />
          <Tabs.Screen name="analytics" options={{ title: 'Аналитика' }} />
          <Tabs.Screen name="more" options={{ title: 'Настройки' }} />
        </Tabs>
      </AppHeader>
    </View>
  )
}
