import Svg, { Circle, Path, Rect } from 'react-native-svg'

export type NotificationIconName = 'bell' | 'calendar' | 'board' | 'friend' | 'friend-plus' | 'friend-check' | 'people' | 'mark-all' | 'erase' | 'trash'
/** Filled silhouettes with cutouts, never a button-shaped background. */
export function NotificationIcon({ name, color, size = 24 }: { name: NotificationIconName; color: string; size?: number }) {
  const friend = name === 'friend' || name === 'friend-plus' || name === 'friend-check'
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    {name === 'bell' && <><Path d="M12 2a7 7 0 0 0-7 7v4.1l-2.1 3.2A1.1 1.1 0 0 0 3.8 18h16.4a1.1 1.1 0 0 0 .9-1.7L19 13.1V9a7 7 0 0 0-7-7Z"/><Path d="M9 19.5h6a3 3 0 0 1-6 0Z"/></>}
    {name === 'calendar' && <><Path fillRule="evenodd" d="M6 4h12a4 4 0 0 1 4 4v1H2V8a4 4 0 0 1 4-4ZM2 10.7h20V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Zm5 3h2v2H7Zm4 0h2v2h-2Zm4 0h2v2h-2Zm-8 4h2v2H7Zm4 0h2v2h-2Z"/><Rect x={6.4} y={1.6} width={2} height={5} rx={1}/><Rect x={15.6} y={1.6} width={2} height={5} rx={1}/></>}
    {name === 'board' && <><Rect x={3} y={3} width={8} height={8} rx={2}/><Rect x={13} y={3} width={8} height={8} rx={2}/><Rect x={3} y={13} width={8} height={8} rx={2}/><Rect x={13} y={13} width={8} height={8} rx={2}/></>}
    {friend && <><Circle cx={9} cy={6.8} r={4}/><Path d="M2 21v-2.5a7 7 0 0 1 14 0V21Z"/>{name === 'friend-plus' && <Path d="M17 5h2v4h4v2h-4v4h-2v-4h-4V9h4Z"/>}{name === 'friend-check' && <Path d="m14.1 9.5 2.8 2.8 5-5 1.4 1.4-6.4 6.4-4.2-4.2Z"/>}</>}
    {name === 'people' && <><Circle cx={9} cy={7.4} r={4}/><Path d="M2 21v-2.5a7 7 0 0 1 14 0V21ZM16.3 4a3.7 3.7 0 1 1 0 7.4 5.8 5.8 0 0 0 0-7.4ZM15.2 12.8c4.5-.7 6.8 2 6.8 5.8V21h-4.3v-2.5c0-2.3-.9-4.2-2.5-5.7Z"/></>}
    {name === 'mark-all' && <Path d="M2 12.5 3.8 10.7l4 4L17 5.5l1.8 1.8L7.8 18.3Zm8.8 6.1 1.8-1.8 9-9 1.8 1.8-10.8 10.8Z"/>}
    {name === 'erase' && <><Path d="M14.4 3a2.4 2.4 0 0 1 3.4 0l4.2 4.2a2.4 2.4 0 0 1 0 3.4l-6.2 6.2-7.6-7.6Z"/><Path d="m6.8 10.6 7.6 7.6-2.7 2.7H7.4a2.5 2.5 0 0 1-1.8-.7L1.9 16.5a1 1 0 0 1 0-1.4Z" opacity={.75}/><Rect x={14} y={20} width={8} height={1.6} rx={.8}/></>}
    {name === 'trash' && <Path fillRule="evenodd" d="M9 2h6l1 3h6v2H2V5h6ZM5 9h14l-1 12H6Zm4 2v8h2v-8Zm4 0v8h2v-8Z"/>}
  </Svg>
}
