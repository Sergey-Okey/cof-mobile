import { AnalyticsPanel } from '@/components/analytics/AnalyticsPanel'
import { Screen } from '@/components/ui/Screen'

export default function AnalyticsScreen() {
  return <Screen safeTop={false}><AnalyticsPanel /></Screen>
}
