type Tone = 'NOTE'|'TIP'|'IMPORTANT'|'CAUTION'|'SUCCESS'
type Block = {kind:'paragraph'|'heading'|'list'|'separator'|'code'|'callout';lines:string[];start?:number;tone?:Tone;title?:string}
const titles: Record<Tone,string> = {NOTE:'Контекст',TIP:'Совет',IMPORTANT:'Главное',CAUTION:'Обрати внимание',SUCCESS:'Результат'}
export function parseTimiBlocks(text: string): Block[] {
  const lines = text.slice(0, 32000).replace(/\r\n/g,'\n').split('\n')
  const blocks: Block[] = []
  let current: Block | undefined
  let code = false
  const flush = () => { if(current) blocks.push(current); current = undefined }
  for(const raw of lines) {
    const line = raw.trim()
    if(line.startsWith('```')) { if(code) {flush();code=false} else {flush(); current={kind:'code',lines:[]};code=true} continue }
    if(code) {current!.lines.push(raw);continue}
    if(!line){flush();continue}
    if(/^[-*_]{3,}$/.test(line)){flush();blocks.push({kind:'separator',lines:[]});continue}
    const heading = /^#{1,6}\s+(.+)$/.exec(line)
    if(heading){flush();blocks.push({kind:'heading',lines:[heading[1]]});continue}
    const callout = /^>\s*\[!(NOTE|TIP|IMPORTANT|CAUTION|SUCCESS)\]\s*(.*)$/.exec(line)
    if(callout){flush();const tone=callout[1] as Tone;current={kind:'callout',tone,title:callout[2]||titles[tone],lines:[]};continue}
    if(current?.kind==='callout' && line.startsWith('>')){current.lines.push(line.replace(/^>\s?/,''));continue}
    const list=/^(?:([-*•])|(\d+)[.)])\s+(.+)$/.exec(line)
    if(list){const start=list[2] ? Number(list[2]) : undefined
      if(current?.kind!=='list' || (current.start===undefined)!==(start===undefined)){flush();current={kind:'list',lines:[],start}}
      current!.lines.push(list[3]);continue
    }
    if(current?.kind!=='paragraph'){flush();current={kind:'paragraph',lines:[]}}
    current.lines.push(line)
  }
  flush();return blocks
}
export type TimiInlinePart = {kind:'plain'|'bold'|'italic'|'code';text:string} | {kind:'link';text:string;url:string}
export function timiHttpsUrl(raw: string): string | null {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password && !!url.hostname ? url.href : null
  } catch { return null }
}
export function parseTimiInline(text:string): TimiInlinePart[] {
  const pattern=/\*\*([^*]+)\*\*|_([^_]+)_|\u0060([^\u0060]+)\u0060|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g
  const out: TimiInlinePart[]=[]
  let pos=0
  for(const m of text.matchAll(pattern)){
    if(m.index!>pos)out.push({kind:'plain',text:text.slice(pos,m.index)})
    if(m[4] && m[5]) {
      const url = timiHttpsUrl(m[5])
      out.push(url ? {kind:'link',text:m[4],url} : {kind:'plain',text:m[0]})
    } else out.push({kind:m[1]?'bold':m[2]?'italic':'code',text:m[1]||m[2]||m[3]})
    pos=m.index!+m[0].length
  }
  if(pos<text.length)out.push({kind:'plain',text:text.slice(pos)})
  return out
}
