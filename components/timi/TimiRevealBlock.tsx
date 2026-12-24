import { useLayoutEffect, type ReactNode, type ComponentProps } from 'react'
import { Platform } from 'react-native'
import Animated, { Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { TIMI_REVEAL_DURATION, timiRevealDelay } from './timiReplyPresentation'

/** Content always occupies its final layout slot. The bounded stagger changes
 * paint only, so text wrapping, history anchoring and tapping remain stable. */
export function TimiRevealBlock({token,order=0,material=false,children,style,testID}:{
  token?:string;order?:number;material?:boolean;children:ReactNode;style?:ComponentProps<typeof Animated.View>['style'];testID?:string
}){
  const progress=useSharedValue(token?0:1)
  useLayoutEffect(()=>{
    cancelAnimation(progress)
    if(!token){progress.set(1);return}
    progress.set(0)
    progress.set(withDelay(timiRevealDelay(order),withTiming(1,{duration:TIMI_REVEAL_DURATION,easing:Easing.bezier(.16,1,.3,1),reduceMotion:ReduceMotion.System}),ReduceMotion.System))
    return ()=>cancelAnimation(progress)
  },[token,order,progress])
  const transition=useAnimatedStyle(()=>{
    const t=progress.get()
    return {opacity:material&&Platform.OS==='ios'?1:.45+.55*t,transform:[{translateY:6*(1-t)}]}
  })
  return <Animated.View testID={testID} style={[style,transition]}>{children}</Animated.View>
}
