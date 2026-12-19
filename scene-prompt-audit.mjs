import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {loadVerifiedSources,reviewSources} from './source-review.mjs';
import {sceneContext,collectSceneReferences,buildScenePrompt,scenePromptVersion} from './scene-prompts.mjs';
import {scenePresentationVersion} from './public/asset-presentation.js';
export async function auditRuntimeReferences(p,projectDir){
 const findings=[];
 for(const job of p.imageJobs.filter(j=>['scenes','sceneStates'].includes(j.assetKind)&&j.sessionId)){
  if(!/^[a-f0-9-]{36}$/i.test(job.sessionId))continue;
  const dates=[...new Set([new Date(job.at),new Date(new Date(job.at).getTime()+8*3600000)].map(d=>d.toISOString().slice(0,10).replaceAll('-','/')))];let log;
  for(const date of dates){const dir=path.join(os.homedir(),'.codex','sessions',date);const filename=(await fs.readdir(dir).catch(()=>[])).find(f=>f.endsWith(job.sessionId+'.jsonl'));if(filename){log=path.join(dir,filename);break}}
  if(!log)continue;const actual=[];
  for(const line of (await fs.readFile(log,'utf8')).split('\n')){try{const row=JSON.parse(line),item=row.payload;if(row.type!=='response_item'||item?.type!=='custom_tool_call'||!/image_gen__imagegen/.test(item.input||''))continue;const m=item.input.match(/referenced_image_paths\s*:\s*(\[[\s\S]*?\])/);if(m){try{actual.push(...JSON.parse(m[1]))}catch{findings.push({jobId:job.id,code:'UNPARSED_REFERENCE_MANIFEST',message:'工具调用使用了无法静态解析的参考图表达式，需核对本会话。'})}}}catch{}}
  let snapshot={};try{snapshot=JSON.parse(job.inputSignature)}catch{}
  const allowedFromSnapshot=[...(snapshot.style?.refs||[]),...(snapshot.asset?.refs||[]),...(job.assetKind==='sceneStates'?snapshot.parent?.refs||[]:[])].map(r=>path.resolve(path.join(projectDir,'assets',r.url.split('/').at(-1))).toLowerCase());
  const allowed=job.referenceManifest?job.referenceManifest.map(r=>path.resolve(r.path).toLowerCase()):allowedFromSnapshot;const unauthorized=actual.filter(f=>typeof f==='string'&&!allowed.includes(path.resolve(f).toLowerCase()));if(unauthorized.length){const finding={jobId:job.id,sessionId:job.sessionId,code:'UNBOUND_REFERENCE_USED',message:'本任务实际使用了未绑定参考图，输入不符合工单；不能把这次执行作为新提示词已正确验收的证据。',paths:unauthorized,sessionLog:log};findings.push(finding);job.policyReview={status:job.approved?'historical-warning':'invalid',...finding};}
 }
 return findings;
}
export async function auditScenePrompts(p,projectDir,{spaceDecision,timeSpaceDecision,writeArtifacts=true}={}){
 const verified=await loadVerifiedSources(p),changes=[],changed=new Set();
 const record=(asset,key,value,reason)=>{if(JSON.stringify(asset[key])===JSON.stringify(value))return;changes.push({assetId:asset.id,field:key,previous:asset[key],value,reason});asset[key]=value;changed.add(asset.id)};
 for(const a of [...p.scenes,...p.sceneStates])record(a,'outputLayout',{source:'用户已确认制作要求',version:scenePresentationVersion,type:'scene-multiview',grid:'2x2',views:['主视角全景','反向全景','左侧全景','右侧全景'],inheritStandardPerView:!!a.sceneId},'统一标准与分集的四视角输出规格');
 for(const a of [...p.scenes,...p.sceneStates])if(changed.has(a.id))a.version=(a.version||1)+1;
 const entries=[],evidence=[],missingRefs=[];
 for(const kind of ['scenes','sceneStates'])for(const a of p[kind]){
  try{
   const ctx=sceneContext(p,kind,a),review=await reviewSources(p,{episodeId:ctx.episodeId,productionSceneId:ctx.productionSceneId,assetKind:kind,asset:a},verified);
   const refs=collectSceneReferences(p,kind,a).map(r=>{const m=r.url?.match(new RegExp('^/media/'+p.id+'/([a-f0-9-]+\\.(?:png|jpg|webp))$','i'));if(!m)throw Error('参考图不属于当前项目或路径格式不合法：'+r.name);return {...r,path:path.join(projectDir,'assets',m[1])}});
   for(const r of refs)await fs.access(r.path).catch(()=>{missingRefs.push({assetId:a.id,path:r.path});throw Error('已绑定参考图文件不存在：'+r.name)});
   const packet=buildScenePrompt(p,kind,a,review,refs);a.promptPlan={version:scenePromptVersion,basisVersion:a.version,at:review.at,context:packet.context,visualPrompt:packet.visualPrompt,issues:packet.issues,referencePolicy:packet.referencePolicy,referenceNames:refs.map(r=>({name:r.name,role:r.role,owner:r.owner})),reviewId:review.id};
   entries.push({kind,id:a.id,name:a.name,episodeId:ctx.episodeId,productionSceneId:ctx.productionSceneId,referenceCount:refs.length,referencePolicy:packet.referencePolicy,issues:packet.issues,reviewId:review.id,promptLength:packet.executionPrompt.length});evidence.push({kind,id:a.id,sourceReview:review,packet,references:refs});
  }catch(e){a.promptPlan={version:scenePromptVersion,basisVersion:a.version,at:new Date().toISOString(),issues:[{code:'AUDIT_FAILURE',severity:'error',message:e.message}]};entries.push({kind,id:a.id,name:a.name,issues:a.promptPlan.issues});}
 }
 const runtimeFindings=await auditRuntimeReferences(p,projectDir);
 const result={version:scenePromptVersion,at:new Date().toISOString(),sourceVersions:[{kind:'script',sha256:p.sourceFiles.script.sha256},{kind:'art',sha256:p.sourceFiles.art.sha256}],summary:{standards:p.scenes.length,episodeScenes:p.sceneStates.length,checked:entries.length,compiled:entries.filter(x=>x.reviewId).length,sourceErrors:entries.filter(x=>x.issues.some(i=>i.severity==='error')).length,prerequisites:entries.filter(x=>x.issues.some(i=>i.severity==='prerequisite')).length,warnings:entries.filter(x=>x.issues.some(i=>i.severity==='warning')).length,unboundStandards:entries.filter(x=>x.kind==='scenes'&&x.referenceCount===0).length,runtimeFindings:runtimeFindings.length},changes,entries,missingRefs,runtimeFindings};
 if(writeArtifacts)await fs.writeFile(path.join(projectDir,'scene-prompt-audit.json'),JSON.stringify(result,null,2));if(writeArtifacts)await fs.writeFile(path.join(projectDir,'scene-prompt-evidence.json'),JSON.stringify({version:scenePromptVersion,sourceVersions:result.sourceVersions,evidence},null,2));
 const markdown=['# 场景提示词全量检查','',`标准场景 ${result.summary.standards}；分集场景 ${result.summary.episodeScenes}；已检查 ${result.summary.checked}；成功编译 ${result.summary.compiled}。`,'','原文错误/未确认矛盾与参考图前置条件分开统计。没有参考图的标准资产正常按文字生成；分集资产需要正确的已确认标准图。','','| 类型 | 资产 | 原文场次 | 参考数 | 待处理项 |','|---|---|---|---:|---|',...entries.map(x=>`| ${x.kind==='scenes'?'标准':'分集'} | ${x.name} (${x.id}) | ${x.productionSceneId||'未定位'} | ${x.referenceCount??'-'} | ${x.issues.map(i=>`[${i.severity}] ${i.message}`).join('；').replaceAll('|','／')||'无'} |`),'','## 本次修改','','原文引用不删除，用户确认的处理与原文分别记录。',...changes.map(x=>`- ${x.assetId} / ${x.field}：${x.reason}`),'','## 验证边界','','本次为原文、提示词与绑定链路检查，未批量生成或验收105张图片。'];markdown.push('','## 历史实际调用检查','',...runtimeFindings.map(x=>'- '+x.jobId+'：'+x.message+(x.paths?'；实际引用：'+x.paths.join('、'):'')),'',`已补齐体育馆走廊、宿舍楼下、机房外走廊、体育场走廊和礼堂后台的独立空间；当前标准场景${p.scenes.length}个、分集场景${p.sceneStates.length}个。原始剧本、美术全文与历史图片未改写。`,'尚未批量生图，报告中的标准图前置条件不能误读为首次标准资产也需要参考图。');if(writeArtifacts)await fs.writeFile(path.join(projectDir,'场景提示词检查报告.md'),markdown.join('\n'));
 p.scenePromptAudit=result;return result;
}