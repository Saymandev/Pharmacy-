// Keep normal platform commands small; bulk price evidence has a dedicated bounded envelope.
export function isBulkPriceCommand(path: readonly string[]): boolean {
  return path.length===3&&path[0]==='medicine-master'&&path[1]==='verification'&&path[2]==='bulk-prices';
}
export function platformCommandByteLimit(path: readonly string[]): number {
  if(isBulkPriceCommand(path))return 1024*1024;
  if(path[0]==='operations'&&['announcement-preview','announcements'].includes(path[2]))return 32768;
  return 8192;
}
export async function readBoundedCommand(request: Request,limit:number):Promise<string|null>{
  const reader=request.body?.getReader();
  if(!reader)return null;
  let size=0;
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const chunks:string[]=[];
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();return null;}
      chunks.push(decoder.decode(value,{stream:true}));
    }
    chunks.push(decoder.decode());
    return chunks.join('');
  }finally{reader.releaseLock();}
}
