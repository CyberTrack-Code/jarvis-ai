export async function* lines(body:ReadableStream<Uint8Array>,limit=512000) {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8",{fatal:true});
  let pending = "";
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes>limit) throw new Error("Stream exceeds its size limit.");
      pending += decoder.decode(chunk.value,{stream:true});
      let end = pending.indexOf("\n");
      while (end>=0) {
        yield pending.slice(0,end).replace(/\r$/,"");
        pending = pending.slice(end+1);
        end = pending.indexOf("\n");
      }
    }
    pending += decoder.decode();
    if (pending) yield pending;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function* sse(body:ReadableStream<Uint8Array>,limit?:number) {
  let event = "message";
  let data:string[] = [];
  for await (const line of lines(body,limit)) {
    if (!line) {
      if (data.length) yield {event,data:data.join("\n")};
      event = "message";data = [];
    } else if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /,""));
  }
  if (data.length) yield {event,data:data.join("\n")};
}
