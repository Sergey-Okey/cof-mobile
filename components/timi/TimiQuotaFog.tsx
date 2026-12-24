import { useEffect } from 'react'
import { StyleSheet, View, type DimensionValue } from 'react-native'
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import { useTheme } from '@/lib/theme'

const dots = Array.from({length:24},(_,i)=>({x:(i*17+9)%100,y:(i*29+11)%100,size:i%3===0?2:1}))
export function TimiQuotaFog() {
  const {resolved}=useTheme()
  const enabled=useMotionEnabled()
  const drift=useSharedValue(0)
  useEffect(()=>{
    drift.set(enabled?withRepeat(withTiming(1,{duration:4800,easing:Easing.inOut(Easing.sin),reduceMotion:ReduceMotion.System}),-1,true):0)
    return ()=>cancelAnimation(drift)
  },[enabled,drift])
  const shift=useAnimatedStyle(()=>({transform:[{translateX:(drift.get()-.5)*45},{translateY:(drift.get()-.5)*12}]}))
  const dark=resolved==='dark'
  return <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
    <Animated.View style={[styles.cloud,shift]}>
      <View style={[StyleSheet.absoluteFill,{backgroundColor:dark?'rgba(115,115,121,.18)':'rgba(164,166,171,.18)'}]}/>
      {dots.map((dot,index)=><View key={index} style={{position:'absolute',left:(dot.x+'%') as DimensionValue,top:(dot.y+'%') as DimensionValue,width:dot.size,height:dot.size,borderRadius:dot.size,backgroundColor:dark?'rgba(255,255,255,.26)':'rgba(20,20,20,.17)'}}/>)}
    </Animated.View>
  </View>
}
const styles=StyleSheet.create({cloud:{position:'absolute',left:-32,right:-32,top:-12,bottom:-12}})
