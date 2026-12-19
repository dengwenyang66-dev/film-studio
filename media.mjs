import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

export function imageFormat(bytes){if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'webp';throw Error('生成结果不是可识别的 PNG、JPEG 或 WebP 图像')}
export async function importGeneratedImage(item,projectDir,pid){
 if(item.failure)throw Error('Codex 生图失败：'+JSON.stringify(item.failure));
 let bytes;
 if(item.savedPath){const file=await fs.realpath(item.savedPath);const roots=await Promise.all([path.join(os.homedir(),'.codex','generated_images'),path.join(projectDir,'assets')].map(r=>fs.realpath(r).catch(()=>path.resolve(r))));if(!roots.some(r=>{const rel=path.relative(r,file);return rel&&!rel.startsWith('..')&&!path.isAbsolute(rel)}))throw Error('生图文件不在受支持的生成目录内，已阻止自动读取');const stat=await fs.stat(file);if(stat.size>30000000)throw Error('生成图片超过 30 MB');bytes=await fs.readFile(file)}
 else if(item.result){const raw=item.result.replace(/^data:image\/\w+;base64,/,'');if(raw.length>42000000)throw Error('生成图片超过 30 MB');bytes=Buffer.from(raw,'base64')}
 else throw Error(item.fileId?'Codex 返回了图片附件 ID，但没有可读取的本地文件；请在 Codex 中保存图片后上传。':'Codex 没有返回可读取的图片结果');
 const ext=imageFormat(bytes),name=crypto.randomUUID()+'.'+ext;await fs.mkdir(path.join(projectDir,'assets'),{recursive:true});await fs.writeFile(path.join(projectDir,'assets',name),bytes);return {url:`/media/${pid}/${name}`,name:'Codex 生成图片',mime:ext==='jpg'?'image/jpeg':'image/'+ext,generationId:item.generationId||item.id};
}
