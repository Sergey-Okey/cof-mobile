export type AttachmentTileSlot = {
  key: 'file' | 'photo' | 'camera' | 'clipboard' | 'task-picker' | 'card' | 'file-preview' | 'photo-preview'
  kind: 'pick-file' | 'pick-photo' | 'pick-camera' | 'pick-clipboard' | 'pick-task' | 'file' | 'photo' | 'card'
}

/** Preserve the source square identity through the picker-to-preview commit.
 * An existing attachment stays separately visible when reopening the picker. */
export function attachmentTileSlots({ picker, file, photo, card, photoSource='photo' }: {
  picker: boolean; file: boolean; photo: boolean; card: boolean; photoSource?:'photo'|'camera'
}): AttachmentTileSlot[] {
  const tiles: AttachmentTileSlot[] = []
  if (picker) tiles.push({ key: 'file', kind: 'pick-file' }, { key: 'photo', kind: 'pick-photo' },{key:'camera',kind:'pick-camera'},{key:'clipboard',kind:'pick-clipboard'},{key:'task-picker',kind:'pick-task'})
  if (card) tiles.push({ key: 'card', kind: 'card' })
  if (photo) tiles.push({ key: picker ? 'photo-preview' : photoSource, kind: 'photo' })
  if (file) tiles.push({ key: picker ? 'file-preview' : 'file', kind: 'file' })
  return tiles
}

export type VoicePhasePresentation = 'idle' | 'preparing' | 'recording' | 'transcribing'
export function voiceStageCopy(phase: VoicePhasePresentation, held: boolean) {
  switch (phase) {
    case 'preparing': return { title: 'Микрофон', detail: 'Подготавливаю…', recording: false }
    case 'recording': return { title: 'Запись', detail: held ? 'Отпусти, чтобы отправить' : 'Нажми ещё раз', recording: true }
    case 'transcribing': return { title: 'Обработка', detail: 'Распознаю речь…', recording: false }
    default: return null
  }
}

/** Center the full group only when it fits the measured viewport. Overflow
 * starts at zero and remains horizontally scrollable, never negatively inset. */
export function attachmentRowLayout(width:number,size:number,count:number,gap:number){
  const total=Math.max(0,count)*Math.max(0,size)+Math.max(0,count-1)*Math.max(0,gap)
  return {total,centered:width>0&&total<=width+.5}
}

export function mergeTimiClipboard(draft:string,clipboard:string,limit:number){
  const text=clipboard.trim()
  if(!text||text.includes('\u0000'))return {ok:false,reason:'empty'} as const
  const next=draft+(draft&&!/\s$/.test(draft)?'\n':'')+text
  if(next.length>limit)return {ok:false,reason:'too-long'} as const
  return {ok:true,text:next} as const
}

/** A pure fit calculation: show all tools when their touch targets can fit.
 * Selected attachments keep their existing preferred size. */
export function attachmentToolSize(width:number,preferred:number,count:number,gap:number,toolsOnly:boolean){
  if(!toolsOnly||width<=0||count<=0)return preferred
  return Math.min(preferred,Math.max(48,Math.floor((width-Math.max(0,count-1)*gap)/count)))
}

/** Shared slots give every tile the same icon centre and first-line baseline.
 * A two-line filename or unavailable caption cannot move its neighbours. */
export function attachmentTileTypography(size:number){
  const compact=size<70
  return {compact,iconHeight:compact?18:24,labelHeight:compact?15:30,gap:compact?2:4}
}
