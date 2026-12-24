import type { TimiActionReport } from '@/lib/timiActions'

export const TIMI_REVEAL_DURATION=220
export function timiRevealDelay(order:number){return Math.max(0,Math.min(6,order))*24}

export function timiReportSummary(actions:readonly Pick<TimiActionReport,'kind'>[]){
  let confirmed=0,warnings=0
  for(const action of actions){if(action.kind==='warn')warnings++;else confirmed++}
  return {confirmed,warnings,state:confirmed?(warnings?'partial':'confirmed'):'unconfirmed'} as const
}
