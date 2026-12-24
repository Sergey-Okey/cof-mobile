import Svg, { Circle, Path, Rect } from 'react-native-svg'

import { useTheme } from '@/lib/theme'

// Знак бренда: три узла и две связи — то же ядро, что на иконке приложения,
// но вектором: не зависит от загрузки PNG, чёткий на любом DPI и красится
// токеном темы. PNG-иконка осталась только для сплэша и магазина.
export function CofGlyph({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M8.4 14.6 13.2 7.9"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <Path
        d="M9.4 16.6c2.2-.5 4.6-.5 6.8 0"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <Circle cx={12.9} cy={5.6} r={2.4} fill={color} />
      <Circle cx={6.6} cy={16.8} r={2.4} fill={color} />
      <Circle cx={18.6} cy={17.4} r={2.4} fill={color} />
    </Svg>
  )
}

// Круглый вензель для шапок: марка в «колодце», как кнопки-круги рядом.
export function CofBadge({ size = 44 }: { size?: number }) {
  const { palette, accent } = useTheme()

  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Circle cx={22} cy={22} r={21} fill={accent} />
      <Path
        d="M16.2 25.8 23.4 16.4"
        stroke={palette.background}
        strokeWidth={3.4}
        strokeLinecap="round"
      />
      <Path
        d="M17.6 28.3c3.1-.7 6.5-.7 9.6 0"
        stroke={palette.background}
        strokeWidth={3.4}
        strokeLinecap="round"
      />
      <Circle cx={23} cy={13.2} r={3.2} fill={palette.background} />
      <Circle cx={14} cy={28.6} r={3.2} fill={palette.background} />
      <Circle cx={31} cy={29.4} r={3.2} fill={palette.background} />
    </Svg>
  )
}

/** The current COF Board favicon, also used in the mobile web header. */
export function CofHeaderMark({ size = 32 }: { size?: number }) {
  return (
    <Svg testID="cof-header-mark" width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Rect x={1} y={1} width={62} height={62} rx={14} fill="#111215" />
      <Path d="M14 46 C 26 40 30 33 30 17" fill="none" stroke="#f3f4f5" strokeWidth={3.8} strokeLinecap="round" />
      <Path d="M14 46 Q 32 39 50 46" fill="none" stroke="#f3f4f5" strokeWidth={3.8} strokeLinecap="round" />
      <Circle cx={30} cy={17} r={5.1} fill="#f3f4f5" />
      <Circle cx={14} cy={46} r={5.1} fill="#f3f4f5" />
      <Circle cx={50} cy={46} r={5.1} fill="#f3f4f5" />
    </Svg>
  )
}
