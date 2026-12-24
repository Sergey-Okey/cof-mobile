export const TIMI_CHUNK_LIMIT = 768 * 1024
export const TIMI_MAX_MEDIA_BYTES = 300 * 1024 * 1024
export function validMediaOffset(offset: unknown, size: number): offset is number {
  return typeof offset === 'number' && Number.isSafeInteger(offset) && offset >= 0 && offset <= size
}
export function timiChunkBytes(advertised: unknown) {
  if (typeof advertised !== 'number' || !Number.isSafeInteger(advertised) || advertised <= 0) throw new Error('Сервер не подтвердил размер фрагмента.')
  return Math.min(TIMI_CHUNK_LIMIT, advertised)
}
export function waitMediaRetry(signal: AbortSignal, delay: number): Promise<void> {
  if(signal.aborted)return Promise.reject(new Error('Загрузка остановлена.'))
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);reject(new Error('Загрузка остановлена.'))}
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},delay)
    signal.addEventListener('abort',cancel,{once:true})
  })
}
type ChunkTransfer<T> = {
  size: number; chunkBytes: number; offset: number; signal: AbortSignal
  read: (offset: number, length: number) => Promise<T>
  put: (offset: number, length: number, chunk: T) => Promise<number>
  check: () => Promise<number>
  recoverable: (error: unknown) => boolean
  progress: (offset: number, size: number) => void
  delay?: (signal: AbortSignal, ms: number) => Promise<void>
}
export async function uploadConfirmedChunks<T>(options: ChunkTransfer<T>) {
  const {size,signal,read,put,check,recoverable,progress}=options
  if (!Number.isSafeInteger(size) || size <= 0 || size > TIMI_MAX_MEDIA_BYTES || !validMediaOffset(options.offset, size)) throw new Error('Некорректный размер вложения.')
  const chunkBytes=timiChunkBytes(options.chunkBytes)
  let offset=options.offset
  progress(offset,size)
  while(offset<size){
    if(signal.aborted)throw new Error('Загрузка остановлена.')
    const length=Math.min(chunkBytes,size-offset)
    const chunk=await read(offset,length)
    const expected=offset+length
    let acknowledged=false
    for(let attempt=0;attempt<3;attempt++){
      if(signal.aborted)throw new Error('Загрузка остановлена.')
      try{
        const confirmed=await put(offset,length,chunk)
        if(confirmed!==expected)throw new Error('Сервер вернул неверную позицию загрузки.')
        acknowledged=true;break
      }catch(error){
        if(signal.aborted||!recoverable(error)||attempt===2)throw error
        // Only the server-confirmed offset decides whether a retry is safe.
        let confirmed: number | null = null
        try { confirmed=await check() }
        catch (statusError) { if(signal.aborted || !recoverable(statusError))throw statusError }
        if(confirmed===expected){acknowledged=true;break}
        if(confirmed!==null && confirmed!==offset)throw new Error('Позиция загрузки изменилась. Выберите файл повторно.')
        await (options.delay ?? waitMediaRetry)(signal,250+attempt*500)
      }
    }
    if(!acknowledged)throw new Error('Фрагмент не подтверждён сервером.')
    offset=expected
    progress(offset,size)
  }
  return offset
}
