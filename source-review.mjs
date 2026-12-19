import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),root=path.dirname(fileURLToPath(import.meta.url));
const python=process.env.FILM_STUDIO_PYTHON||'python';
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const compact=s=>String(s).replace(/\s+/g,'');
async function readOriginal(source){let filename=source.originalPath,retained=false;let bytes;try{bytes=await fs.readFile(filename)}catch{filename=source.retainedPath;bytes=await fs.readFile(filename);retained=true}if(digest(bytes)!==source.sha256)throw Error(path.basename(filename)+' 已变化，请重新导入并复核后再制作');const {stdout}=await exec(python,[path.join(root,'extract_docx.py'),filename],{encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8'},maxBuffer:5000000,windowsHide:true});const parsed=JSON.parse(stdout);return {filename,retained,sha256:source.sha256,text:parsed.text.replace(/\r\n/g,'\n'),paragraphs:parsed.paragraphs}}
export async function loadVerifiedSources(p){
 if(!p.sourceFiles||!p.artLibrary)throw Error('请先完整导入剧本与美术原文件，再开始该集制作');
 const [script,art]=await Promise.all([readOriginal(p.sourceFiles.script),readOriginal(p.sourceFiles.art)]);
 if(script.text!==p.script.replace(/\r\n/g,'\n'))throw Error('项目剧本与源 DOCX 不一致，请先核对修改，不能按不同版本继续制作');
 if(compact(art.text)!==compact(p.artLibrary.fullText))throw Error('项目美术资料与源 DOCX 不一致，请重新复核导入');
 return {script,art,projectId:p.id};
}
export async function reviewSources(p,{episodeId=p.activeEpisode,productionSceneId,assetKind,asset}={},verified){
 const {script,art,projectId}=verified||await loadVerifiedSources(p);if(projectId!==p.id)throw Error('原文复核快照不属于当前项目');
 const e=p.episodes.find(e=>e.id===episodeId);if(!e)throw Error('请选择要制作的集数');
 const previous=p.episodes.find(v=>v.number===e.number-1),next=p.episodes.find(v=>v.number===e.number+1);
 const scenes=productionSceneId?e.productionPlan.scenes.filter(s=>s.id===productionSceneId):e.productionPlan.scenes;
 const charIds=new Set(scenes.flatMap(s=>s.characterBindings.map(b=>b.characterId)));if(assetKind==='characters')charIds.add(asset.id);if(assetKind==='states')charIds.add(asset.characterId);
 const designIds=new Set(scenes.flatMap(s=>s.artSceneDesignIds));if(assetKind==='scenes'&&asset.artDesignId)designIds.add(asset.artDesignId);
 const propIds=new Set(scenes.flatMap(s=>s.propBindings.map(b=>b.propId)));if(assetKind==='props')propIds.add(asset.id);if(assetKind==='propStates')propIds.add(asset.propId);
 const excerpts=[{id:'GLOBAL_ART',type:'总体美术设定',quote:p.style.artDirection.text},...p.artLibrary.characterDesigns.filter(c=>charIds.has(c.characterId)).map(c=>({id:c.id,type:'人物美术',quote:c.text})),...p.artLibrary.sceneDesigns.filter(c=>designIds.has(c.id)).map(c=>({id:c.id,type:'场景美术',quote:c.source.quote})),{id:e.id+':COSTUME',type:'逐集服装',quote:e.productionPlan.costume.source.quote},...p.artLibrary.propDesigns.filter(c=>propIds.has(c.id)).map(c=>({id:c.id,type:'道具美术',quote:c.source.quote})),...p.artLibrary.emphases.filter(c=>c.sceneIds.some(id=>scenes.some(s=>s.id===id))).map(c=>({id:c.id,type:'重点美术场次',quote:c.source.quote})),...p.artLibrary.productionNotes.filter(c=>c.sceneIds.some(id=>scenes.some(s=>s.id===id))).map(c=>({id:c.id,type:'制作备注',quote:c.text}))];
 for(const x of excerpts)if(!compact(art.text).includes(compact(x.quote)))throw Error('美术来源引文不匹配：'+x.id);
 const sourceSceneText=scenes.map(s=>s.sourceText).join('\n\n');for(const sc of scenes)if(!script.text.includes(sc.sourceText))throw Error('剧本场次引文不匹配：'+sc.id);
 return {id:crypto.randomUUID(),at:new Date().toISOString(),status:'original_files_loaded_and_verified',episodeId,productionSceneId:productionSceneId||null,sources:[{kind:'script',filename:script.filename,sha256:script.sha256,retainedCopy:script.retained},{kind:'art',filename:art.filename,sha256:art.sha256,retainedCopy:art.retained}],scriptOriginal:sourceSceneText,previousEnding:previous?.productionPlan.scenes.at(-1)?.actions.at(-1)?.text||'',nextOpening:next?.productionPlan.scenes[0]?.actions[0]?.text||'',artOriginalExcerpts:excerpts,instruction:'开始制作前先逐项复核以上原文。报告具体依据与冲突；不能把原文已载入当成内容已通过验收。用户明确要求全员亚裔、韩语对白。'};
}
