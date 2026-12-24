import { StyleSheet, Text, View } from 'react-native'
import Animated,{ FadeInUp, FadeOutDown, ReduceMotion } from 'react-native-reanimated'
import Check from 'lucide-react-native/icons/check'
import { radius,space,type,weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

/** Copy acknowledgement is a passive, bounded pill, never a full overlay. */
export function TimiCopyToast({bottom,motion}:{bottom:number;motion:boolean}){
  const {palette}=useTheme()
  return <View style={[styles.anchor,{bottom}]} pointerEvents="none">
    <Animated.View testID="timi-copy-toast" pointerEvents="none" accessibilityLiveRegion="polite"
      entering={motion?FadeInUp.duration(190).reduceMotion(ReduceMotion.System):undefined}
      exiting={motion?FadeOutDown.duration(150).reduceMotion(ReduceMotion.System):undefined}
      style={[styles.pill,{backgroundColor:palette.surface3,borderColor:palette.uiBorder}]}>
      <Check size={17} color={palette.success}/><Text style={[styles.label,{color:palette.text}]}>Скопировано</Text>
    </Animated.View>
  </View>
}
const styles=StyleSheet.create({
 anchor:{position:'absolute',left:0,right:0,zIndex:7,alignItems:'center'},
 pill:{flexDirection:'row',alignItems:'center',gap:space[2],paddingHorizontal:space[3],paddingVertical:space[2],borderWidth:StyleSheet.hairlineWidth,borderRadius:radius.pill},
 label:{fontSize:type.sm,fontWeight:weight.medium},
})
