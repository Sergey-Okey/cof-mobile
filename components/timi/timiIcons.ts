// Карта имён виджетов/опций Тими на иконки lucide — как utils/timiIcons.ts веба.
import Calendar from 'lucide-react-native/dist/esm/icons/calendar.mjs'
import Check from 'lucide-react-native/dist/esm/icons/check.mjs'
import Clock from 'lucide-react-native/dist/esm/icons/clock.mjs'
import Flame from 'lucide-react-native/dist/esm/icons/flame.mjs'
import Heart from 'lucide-react-native/dist/esm/icons/heart.mjs'
import Leaf from 'lucide-react-native/dist/esm/icons/leaf.mjs'
import List from 'lucide-react-native/dist/esm/icons/list.mjs'
import Rocket from 'lucide-react-native/dist/esm/icons/rocket.mjs'
import Sparkles from 'lucide-react-native/dist/esm/icons/sparkles.mjs'
import Star from 'lucide-react-native/dist/esm/icons/star.mjs'
import Target from 'lucide-react-native/dist/esm/icons/target.mjs'
import TrendingUp from 'lucide-react-native/dist/esm/icons/trending-up.mjs'
import Trophy from 'lucide-react-native/dist/esm/icons/trophy.mjs'
import Wallet from 'lucide-react-native/dist/esm/icons/wallet.mjs'
import Zap from 'lucide-react-native/dist/esm/icons/zap.mjs'
import { createElement } from 'react'
import type { LucideIcon } from 'lucide-react-native'

import Search from 'lucide-react-native/icons/search'
import BookOpen from 'lucide-react-native/icons/book-open'
import Users from 'lucide-react-native/icons/users'
import Briefcase from 'lucide-react-native/icons/briefcase'
import Map from 'lucide-react-native/icons/map'
import Settings from 'lucide-react-native/icons/settings'
import Layers from 'lucide-react-native/icons/layers'
import Shield from 'lucide-react-native/icons/shield'
import ArrowRight from 'lucide-react-native/icons/arrow-right'
import Pause from 'lucide-react-native/icons/pause'
import CircleHelp from 'lucide-react-native/icons/circle-help'
import Brain from 'lucide-react-native/icons/brain'

const ICONS: Record<string, LucideIcon> = {
  search: Search, book: BookOpen, users: Users, briefcase: Briefcase, map: Map,
  settings: Settings, layers: Layers, shield: Shield, 'arrow-right': ArrowRight,
  pause: Pause, help: CircleHelp, brain: Brain,
  sparkles: Sparkles,
  target: Target,
  flame: Flame,
  clock: Clock,
  check: Check,
  chart: TrendingUp,
  wallet: Wallet,
  heart: Heart,
  star: Star,
  list: List,
  calendar: Calendar,
  zap: Zap,
  trophy: Trophy,
  rocket: Rocket,
  leaf: Leaf,
}

export function timiIcon(name?: string): LucideIcon {
  return (name && Object.prototype.hasOwnProperty.call(ICONS, name) && ICONS[name]) || Sparkles
}

export function TimiNamedIcon({name,size,color}:{name?:string;size:number;color:string}) {
  return createElement(timiIcon(name), {size,color})
}
