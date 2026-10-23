import { test } from "node:test";
import assert from "node:assert/strict";
import { frames } from "./relay.js";

function frame(payload: Buffer, opcode=1, fin=true) {
  const mask=Buffer.from([19,7,202,81]);
  const extended=payload.length>=65536?8:payload.length>=126?2:0;
  const header=Buffer.alloc(2+extended+4);
  header[0]=(fin?128:0)|opcode;
  header[1]=128|(extended===8?127:extended===2?126:payload.length);
  if(extended===8)header.writeBigUInt64BE(BigInt(payload.length),2);
  if(extended===2)header.writeUInt16BE(payload.length,2);
  mask.copy(header,2+extended);
  const data=Buffer.from(payload);
  for(let i=0;i<data.length;i++)data[i]=data[i]!^mask[i%4]!;
  return Buffer.concat([header,data]);
}

test("capture preserves large masked JSON across arbitrary TCP splits and Unicode boundaries",()=>{
  const value={model:"gpt-6-luna",text:"🙂 café 中文 ".repeat(10000)},seen:any[]=[];
  const consume=frames(v=>seen.push(v)),wire=frame(Buffer.from(JSON.stringify(value)));
  for(let offset=0;offset<wire.length;offset+=37)consume(wire.subarray(offset,offset+37));
  assert.deepEqual(seen,[value]);
});

test("capture reassembles fragmented messages with an interleaved control frame",()=>{
  const value={text:"A🙂Z"},body=Buffer.from(JSON.stringify(value)),cut=body.indexOf(Buffer.from("🙂"))+1,seen:any[]=[];
  const consume=frames(v=>seen.push(v));
  consume(Buffer.concat([frame(body.subarray(0,cut),1,false),frame(Buffer.from("ping"),9),frame(body.subarray(cut),0,true)]));
  assert.deepEqual(seen,[value]);
});

test("capture distinguishes a prewarm and a generating request in one TCP chunk",()=>{
  const seen:any[]=[],consume=frames(v=>seen.push(v));
  consume(Buffer.concat([frame(Buffer.from('{"generate":false}')),frame(Buffer.from('{"model":"gpt-6-luna"}'))]));
  assert.deepEqual(seen,[{generate:false},{model:"gpt-6-luna"}]);
});

test("capture refuses compression instead of silently recording corrupted request evidence",()=>{
  const wire=frame(Buffer.from("{}"));wire[0]=wire[0]!|64;
  assert.throws(()=>frames(()=>{})(wire),/uncompressed/);
});
