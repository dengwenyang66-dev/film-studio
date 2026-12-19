const stateError=message=>Object.assign(new Error(message),{status:400});
const visualFields=['wardrobe','hair','wetness','stains','injury'];
const normalized=s=>String(s||'').replace(/[\s，,。；;：:、+＋（）()]/g,'');
export function validateStateReuse(p){
 const groups=Map.groupBy(p.states||[],s=>s.episodeId+':'+s.characterId);
 for(const states of groups.values()){
  if(states.filter(s=>!s.variantOf).length>1)throw stateError('同一集同一人物只能有一个基础造型；无变化请复用，有变化请从原造型新增变化分支。');
  const fingerprints=new Set();for(const s of states){const key=JSON.stringify(visualFields.map(k=>normalized(s[k])));if(fingerprints.has(key))throw stateError('同一人物本集已有外观相同的造型，请复用该资产，不能重复创建变化分支');fingerprints.add(key)}
  for(const s of states){if(!s.variantOf)continue;const parent=states.find(x=>x.id===s.variantOf);if(!parent||parent.id===s.id)throw stateError('变化分支必须绑定同集同人物的已有造型');
   if(!s.changeReason?.trim()||!s.changeSource?.trim())throw stateError('变化分支需要说明实际可见变化及原文依据，不能仅因换场新增造型');
   const quote=normalized(s.changeSource);if(!normalized(p.script).includes(quote)&&!normalized(p.artLibrary?.fullText).includes(quote))throw stateError('造型变化依据必须引用剧本或美术原文');
   if(!visualFields.some(k=>normalized(s[k])!==normalized(parent[k])))throw stateError('该变化分支与原造型没有服装、发型、干湿、污渍或伤势差异，请复用原造型');
   const seen=new Set([s.id]);let cursor=parent;while(cursor){if(seen.has(cursor.id))throw stateError('造型变化关系不能循环');seen.add(cursor.id);cursor=states.find(x=>x.id===cursor.variantOf)}
  }
 }
}
export function consolidateStates(p,reviews){
 const report={merged:[],variants:[],rewired:0,reviewIds:reviews.map(r=>r.id)};const aliases=new Map(),removed=new Set(),at=new Date().toISOString();p.archivedStates||=[];
 const groups=[...Map.groupBy(p.states,s=>s.episodeId+':'+s.characterId)].filter(([,v])=>v.length>1);
 if(groups.length)throw new Error('需要项目专用的合并规则，请先人工复核');
 const resolve=id=>{const seen=new Set();while(aliases.has(id)&&!seen.has(id)){seen.add(id);id=aliases.get(id)}return id};
 for(const x of p.archivedStates)x.canonicalId=resolve(x.canonicalId);
 for(const episode of p.episodes)for(const scene of episode.productionPlan?.scenes||[])for(const binding of scene.characterBindings||[]){const target=resolve(binding.stateId);if(target!==binding.stateId){binding.previousStateId=binding.stateId;binding.stateId=target;report.rewired++}const state=get(target);if(state)state.productionSceneIds=[...new Set([...(state.productionSceneIds||[]),scene.id])];}
 for(const shot of p.shots||[]){for(const [cid,stateId]of Object.entries(shot.characterStateIds||{})){const target=resolve(stateId);if(target!==stateId){shot.characterStateIds[cid]=target;report.rewired++}}}
 for(const job of p.imageJobs||[])if(job.assetKind==='states'&&removed.has(job.assetId)){job.archived=true;job.canonicalAssetId=resolve(job.assetId);job.archiveReason='所属重复造型已合并，图片与原确认记录作为历史保留';}
 const affected=new Set(groups.flatMap(([,v])=>v.map(x=>x.id)));p.states=p.states.filter(s=>!removed.has(s.id));for(const s of p.states)if(affected.has(s.id))s.version=(s.version||1)+1;
 p.reviewRecords.push(...reviews.map(r=>({...r,task:'state-consolidation'})));p.stateReuseAudit||=[];p.stateReuseAudit.push({at,...report});validateStateReuse(p);return report;
}