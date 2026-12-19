import {assetPresentation,scenePresentationVersion} from './public/asset-presentation.js';
export const scenePromptVersion='scene-prompts-20261202-v1';
const compact=s=>String(s||'').replace(/\s/g,'');
export function withoutPromptPlan(asset){if(!asset)return asset;const {promptPlan,...stable}=asset;return stable;}
export function sceneContext(p,kind,a){
 if(kind==='sceneStates'){const e=p.episodes.find(e=>e.id===a.episodeId),s=e?.productionPlan?.scenes.find(s=>s.id===a.productionSceneId);if(!s)throw Error('分集场景的集数或分场绑定无效：'+a.name);return {episodeId:e.id,productionSceneId:s.id,scene:s};}
 const all=p.episodes.flatMap(e=>(e.productionPlan?.scenes||[]).map(s=>({episodeId:e.id,productionSceneId:s.id,scene:s})));
 const direct=all.find(x=>a.source&&x.scene.sourceText.includes(a.source));
 if(direct)return direct;
 if(a.sourceOrigin==='art'&&compact(p.artLibrary.fullText).includes(compact(a.source))){const related=all.find(x=>x.scene.sceneStandardIds?.includes(a.id)||x.scene.relatedSceneStandardIds?.includes(a.id));if(related)return {...related,sourceAuthority:'art'};}
 throw Error('标准场景没有可定位的剧本出处：'+a.name+'；不能用当前打开的集数代替');
}
export function collectSceneReferences(p,kind,a){
 const refs=[],add=(items,role,owner)=>{for(const r of items||[])refs.push({...r,role,owner})};
 add(p.style.refs,'用户已绑定的总体风格图：仅继承摄影、色彩与材质，不继承地点、空间或人物','style');
 if(kind==='sceneStates'){const parent=p.scenes.find(x=>x.id===a.sceneId);if(!parent)throw Error('分集场景的标准资产不存在：'+a.name);add(parent.refs,'当前分集场景对应的已确认标准图：逐格继承四视角、空间几何与固定陈设',parent.id);add(a.refs,'用户已绑定的当前环境状态参考：仅继承明确指定的状态，不替换标准空间',a.id)}
 else add(a.refs,'用户明确绑定在此标准场景上的参考：继承已可见空间和材质，本次仍输出四视角',a.id);
 return refs;
}
function sourceIssues(p,kind,a,ctx){
 const decision=p.sceneSourceDecisions?.find(x=>x.sceneId===ctx.productionSceneId&&x.confirmedBy==='user');const issues=[],add=(code,message,severity='warning')=>issues.push({code,message,severity});
 const parent=kind==='sceneStates'?p.scenes.find(x=>x.id===a.sceneId):a;
 for(const c of p.artLibrary.conflicts||[])if(c.status!=='resolved')add(c.id,'项目冲突须先人工复核','error');
 if(kind==='sceneStates'&&ctx.scene.sceneStandardIds.length>1)add('MULTI_SPACE_SCENE','该分场关联多个标准空间；本图只画当前绑定的“'+parent?.name+'”，其余空间作为关系背景，不混进四格。');
 if(kind==='sceneStates'&&!parent?.locked)add('STANDARD_NOT_CONFIRMED','对应场景标准图尚未确认，环境派生前请先确认该空间标准。','prerequisite');
 if(kind==='sceneStates'&&!parent?.refs?.length)add('STANDARD_IMAGE_MISSING','尚无该空间已确认的标准图，分集生成需先确认标准图。','prerequisite');
 if(kind==='sceneStates'&&parent?.refs?.length&&parent.imagePresentationVersion!==scenePresentationVersion)add('LEGACY_STANDARD','已绑定标准图生成时未强制四视角；需核实并更新为四视角基准，不能声称旧图已符合。','prerequisite');
 return issues;
}
function applyConfirmedRelations(p,text){return text||"";}
export function buildScenePrompt(p,kind,a,review,refs=[]){
 const ctx=sceneContext(p,kind,a),parent=kind==='sceneStates'?p.scenes.find(x=>x.id===a.sceneId):a;
 const issues=sourceIssues(p,kind,a,ctx),designId=parent?.artDesignId;
 const sceneArt=(review.artOriginalExcerpts||[]).filter(x=>x.type==='场景美术'&&x.id===designId);
 const related=(p.artLibrary.emphases||[]).filter(x=>x.sceneIds?.includes(ctx.productionSceneId)).map(x=>({id:x.id,quote:x.source.quote}));
 const notes=(p.artLibrary.productionNotes||[]).filter(x=>x.sceneIds?.includes(ctx.productionSceneId)).map(x=>({id:x.id,quote:x.text}));
 const master=review.artOriginalExcerpts.find(x=>x.id==='GLOBAL_ART');
 if(!master)throw Error('场景输入缺少总体美术母版原文');
 const sourceScope={sourceAuthority:ctx.sourceAuthority||'script',header:ctx.scene.sourceText.split('\n')[0],headerRole:ctx.sourceAuthority==='art'?'关联剧本场次；空间标准以所引美术原文为依据，不把关联场头替代标准空间':'原文出处；若有用户确认的制作处理，按下方决定执行',assetSource:a.source,parentSource:parent?.source,art:sceneArt.map(x=>({id:x.id,quote:applyConfirmedRelations(p,x.quote)})),relatedArt:related,productionNotes:notes};
 const refPolicy=refs.length?'本工单只允许使用下列清单中的 '+refs.length+' 张图片；每张用途固定。没有列出的文件一律不是参考，不得自行追加。':'本工单参考图为0张。标准资产首次生成直接依据原文与美术母版，不要求、寻找或补充参考图；调用生图工具时省略 referenced_image_paths 和 num_last_images_to_include。';
 const decisions=(p.artLibrary.conflicts||[]).filter(c=>c.status==='resolved'&&c.sceneIds?.includes(ctx.productionSceneId)&&(!c.resolution?.appliesTo||c.resolution.appliesTo.includes(ctx.productionSceneId))).map(c=>({id:c.id,decision:c.resolution}));const sourceDecision=p.sceneSourceDecisions?.find(x=>x.sceneId===ctx.productionSceneId&&x.confirmedBy==='user');if(sourceDecision)decisions.push({id:'SOURCE_'+ctx.productionSceneId,decision:sourceDecision});
 const visualPrompt=[
  '【产物】'+(kind==='scenes'?'标准场景资产':'分集场景环境资产')+'：'+a.name+'。输出一张同一空间的横向2×2四视角设定板。',
  '【视觉媒介】'+p.constraints.visualStyle+'；当代加拿大蒙特利尔麦吉尔大学及剧本指定地点，韩剧摄影风格不改变故事地域。',
  '【空间范围】'+parent.name+'；布局：'+applyConfirmedRelations(p,parent.layout)+'；材质：'+applyConfirmedRelations(p,parent.materials)+'；固定陈设：'+parent.props+'。未被原文明示的细节属于候选设计，不能声称已被原文规定。',
  '【本资产的空间依据】'+JSON.stringify(sourceScope),
  '【用户已确认的冲突处理，优先于原文冲突部分；保留原文不代表继续执行旧场头】'+JSON.stringify(decisions),
  '【总体美术母版原文，完整保留一次】\n'+master.quote+'\n母版描述是按场景选择的规则库。只执行当前空间适用的色彩、光线、材质和符号，不把全部配色、毛衣、湿发、铁盒或其它地点都画进场景。',
  kind==='sceneStates'?'【本场环境状态】'+JSON.stringify({time:a.time,weather:a.weather,lighting:a.lighting,atmosphere:a.atmosphere,wetness:a.wetness,damage:a.damage,props:a.props})+'。这是同一标准空间的状态变化，不能借环境派生更换房间、建筑或机位。':'【标准与状态分层】本图固定建筑、空间、材质和固定陈设。采用能看清结构的基准照明；来源中的夜戏、雨水、水汽或临时庆典不自动成为所有集数的永久属性。昼夜、天气和情绪灯光在分集环境中按原文执行。',
  '【资产与剧情分层】本图展示空场空间；剧情中的人物、对白、泼酒、亲吻、追逐与慢镜只用于理解使用需求，不画人物表演，不加入未经指定的文字、群众或可移动剧情道具。相关重点美术及制作备注已保留在本任务依据中，不能据此把资产图改成剧情关键帧。',
  assetPresentation(kind),
  '【空间与环境约束】夜间室内按该空间的真实灯具照明，不因“夜场”自动加霓虹、雨或室内降水。四个视角保持一致的时段、天气与道具状态。',
  '【参考图规则】'+refPolicy,
 ].join('\n\n');
 const executionPrompt='执行当前场景生图工单，只生成一张真实图片。\n'+refPolicy+'\n禁止扫描项目/素材目录、读取其它工单或旧回复、读取 project.json 搜寻图片，禁止凭文件名选图，禁止将其它地点图片作为本场附件。阅读技能文本不授权寻找额外图片。任务事实、原文核对和允许的参考图已在当前输入中给齐；本工单未授权其它资产或旧工单作为来源。\n【本次原文复核记录】'+JSON.stringify({id:review.id,at:review.at,sources:review.sources,episodeId:ctx.episodeId,productionSceneId:ctx.productionSceneId})+'\n完整原文与衔接快照作为工单核对记录保存；以下为实际绘制指令：\n'+visualPrompt+'\n【唯一允许的参考图清单】\n'+(refs.map((r,i)=>`${i+1}. ${r.name}；用途：${r.role}；路径：${r.path||r.url}`).join('\n')||'空清单，使用纯文字生成。')+'\n直接使用内置 image_gen / image_gen__imagegen。若工具不可用，报告实际错误，不生成占位图；若发现当前事实存在未处理冲突，明确报告，不擅自改写。';
 return {version:scenePromptVersion,context:{episodeId:ctx.episodeId,productionSceneId:ctx.productionSceneId},visualPrompt,executionPrompt,issues,referencePolicy:refs.length?'explicit-manifest-only':'text-only',reviewId:review.id,sourceScope,decisions,sourceRouting:(review.artOriginalExcerpts||[]).map(x=>({id:x.id,type:x.type,destination:x.id==='GLOBAL_ART'?'visual-master-once':sceneArt.includes(x)?'scene-space':x.type==='人物美术'||x.type==='逐集服装'?'source-audit-only-not-painted':'source-audit-and-related-production-context'}))};
}