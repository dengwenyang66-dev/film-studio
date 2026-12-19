// Build the actual downstream context from explicit project bindings.
const unique=a=>[...new Set(a.filter(Boolean))];
export function findProductionScene(p,sceneId,episodeId=p.activeEpisode){const e=p.episodes.find(e=>e.id===episodeId);return e?.productionPlan?.scenes.find(s=>s.id===sceneId)||null}
export function productionInput(p,{episodeId=p.activeEpisode,productionSceneId,shot,assetKind,asset}={}){
 const e=p.episodes.find(e=>e.id===episodeId);const plan=e?.productionPlan;
 const scene=productionSceneId?findProductionScene(p,productionSceneId,episodeId):shot?.productionSceneId?findProductionScene(p,shot.productionSceneId,shot.episodeId):null;
 const contexts=scene?[scene]:plan?.scenes||[];
 const propIds=unique(contexts.flatMap(s=>s.propBindings.map(b=>b.propId)));
 const focus=assetKind==='props'?[asset]:p.props?.filter(x=>propIds.includes(x.id))||[];
 const extra=assetKind==='propStates'?p.props?.find(x=>x.id===asset.propId):null;
 return {authority:{user:p.constraints,artMasterVersion:p.style.version,artMaster:p.style.artDirection?{world:p.style.artDirection.world,palette:p.style.artDirection.palette,cinematography:p.style.artDirection.cinematography,lighting:p.style.artDirection.lighting,materials:p.style.artDirection.materials,motifs:p.style.artDirection.motifs,routing:p.style.artDirection.routing}:p.style},episode:{id:e?.id,title:e?.title},scenePlans:contexts,propStandards:focus,propParent:extra,productionNotes:(p.artLibrary?.productionNotes||[]).filter(n=>!n.sceneIds?.length||contexts.some(s=>n.sceneIds.includes(s.id))),unresolvedConflicts:(p.artLibrary?.conflicts||[]).filter(c=>c.status!=='resolved'&&(!c.episodes?.length||c.episodes.includes(e?.number))),language:{actualDialogue:'韩语',sourceDialogue:'中文原文保留',translationPolicy:'逐句保留说话人、含义、情绪、停顿；翻译未完成时不得把中文当作实际对白。'},boundary:'这里只是制作依据；引用素材未确认时可提出候选设计，不能宣称正式画面通过验收。'};
}
export function productionPrompt(p,target){const c=productionInput(p,target);return '\n【当前制作依据，必须实际执行】\n'+JSON.stringify(c)+'\n人物身份、服装状态、空间标准、环境状态和道具状态分别继承。逐项落实本场重点美术与制作备注，不把其他集的服装、道具或剧情带入本场。';}
export function coverageAudit(p){
 const lib=p.artLibrary;if(!lib)return {ok:false,issues:['尚未导入完整美术设定集']};
 const scenes=p.episodes.flatMap(e=>e.productionPlan?.scenes||[]);const issues=[];
 for(const e of p.episodes)if(!e.productionPlan?.scenes.length)issues.push(e.id+'没有场次规划');
 for(const s of scenes){if(!s.sceneStandardIds.length)issues.push(s.id+'没有空间标准');if(!s.environmentStateId)issues.push(s.id+'没有环境状态');for(const b of s.characterBindings){if(!p.characters.some(c=>c.id===b.characterId))issues.push(s.id+'人物标准不存在');if(!p.states.some(v=>v.id===b.stateId))issues.push(s.id+'人物状态不存在')}for(const b of s.propBindings)if(!p.props.some(v=>v.id===b.propId))issues.push(s.id+'道具不存在')}
 for(const design of lib.sceneDesigns)if(!p.scenes.some(s=>s.artDesignId===design.id))issues.push(design.id+'未进入场景库');
 for(const prop of lib.propDesigns)if(!p.props.some(s=>s.id===prop.id))issues.push(prop.id+'未进入道具库');
 for(const emphasis of lib.emphases)if(!scenes.some(s=>s.emphasisIds.includes(emphasis.id)))issues.push(emphasis.id+'未关联实际场次');
 for(const note of lib.productionNotes)if(!note.sceneIds.length)issues.push(note.id+'制作备注未关联场次');
 const dialogueCount=scenes.reduce((n,s)=>n+s.dialogues.length,0),actionCount=scenes.reduce((n,s)=>n+s.actions.length,0);
 return {ok:!issues.length,issues,scriptEpisodes:p.episodes.length,scriptScenes:scenes.length,sourceParagraphs:scenes.reduce((n,s)=>n+s.sourceParagraphs.length,0),dialogues:dialogueCount,actions:actionCount,artCharacters:lib.characterDesigns.length,characterCards:p.characters.length,artScenes:lib.sceneDesigns.length,sceneCards:p.scenes.length,costumeRows:lib.costumeRows.length,characterStates:p.states.length,environmentStates:p.sceneStates.length,artProps:lib.propDesigns.length,propCards:p.props.length,propStates:p.propStates.length,emphases:lib.emphases.length,productionNotes:lib.productionNotes.length,conflicts:lib.conflicts.length,unresolvedConflicts:lib.conflicts.filter(c=>c.status!=='resolved').length,actualImages:p.imageJobs?.filter(j=>j.status==='succeeded').length||0,translationCompleted:scenes.reduce((n,s)=>n+s.dialogues.filter(d=>d.ko?.trim()).length,0)};
}
