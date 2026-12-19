export const presentationVersion='asset-sheets-20261130';
const orderCache=new WeakMap();
const natural=new Intl.Collator('zh-CN',{numeric:true});
const regexLiteral=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function appearanceScenes(p){
 const cached=orderCache.get(p);if(cached?.episodes===p.episodes&&cached.script===p.script)return cached.scenes;
 const scenes=[...(p.episodes||[])].sort((a,b)=>(a.number??Number(a.id?.replace(/\D/g,''))) -(b.number??Number(b.id?.replace(/\D/g,'')))).flatMap(e=>[...(e.productionPlan?.scenes||[])].sort((a,b)=>natural.compare(a.id,b.id)).map(s=>({...s,episodeId:e.id,episodeNumber:e.number})));
 orderCache.set(p,{episodes:p.episodes,script:p.script,scenes});return scenes;
}
function aliases(a){return [...new Set([String(a?.name||'').split(/[（(]/)[0].split('·')[0].trim(),...(Array.isArray(a?.aliases)?a.aliases:[])])].filter(Boolean)}
export function assetAppearance(p,kind,a){
 const scenes=appearanceScenes(p),hits=[];
 const add=(index,offset=0,reason='binding')=>{if(index>=0)hits.push({index,offset,reason,sceneId:scenes[index].id,episodeId:scenes[index].episodeId,episodeNumber:scenes[index].episodeNumber})};
 const person=kind==='characters'?a:kind==='states'?(p.characters||[]).find(x=>x.id===a.characterId):null;
 scenes.forEach((scene,index)=>{
  if(['states','sceneStates','propStates'].includes(kind)&&a.episodeId&&scene.episodeId!==a.episodeId)return;
  const text=scene.sourceText||'',source=kind==='states'&&a.variantOf?a.changeSource:a.source;
  const offset=source&&a.sourceOrigin!=='art'&&!(kind==='states'&&/^【/.test(source))?text.indexOf(source):-1;
  if(offset>=0)add(index,offset,'source');
  if(kind==='characters'||kind==='states'){
   const binding=scene.characterBindings?.find(b=>kind==='characters'?b.characterId===a.id:b.stateId===a.id);
   if(binding){const roster=text.match(/^人物[：:]\s*(.+)$/m),names=aliases(person),positions=roster?names.map(n=>roster[1].indexOf(n)).filter(x=>x>=0):[];add(index,positions.length?text.indexOf(roster[0])+Math.min(...positions):100+(scene.characterBindings||[]).indexOf(binding),'cast');}
   if(kind==='characters')for(const action of scene.actions||[])for(const name of aliases(person)){
    const match=action.text.match(new RegExp(regexLiteral(name)+'(?:把|将|站|走|坐|推|抬|放|拿|从|靠|端|低|转|正|看|递|冲|举|掏|拨|蹲|抱|出|进|退|笑|愣|停|望|牵|搂|摔)'));
    if(match)add(index,Math.max(0,text.indexOf(action.text))+match.index,'action');
   }
  }else if(kind==='scenes'){
   if(scene.sceneStandardIds?.includes(a.id))add(index,0,'space');
   for(const name of String(a.name||'').replace(/[（(].*$/,'').split('/').filter(x=>x.length>=4))for(const action of scene.actions||[]){const match=action.text.match(new RegExp(regexLiteral(name)+'[。，,：:]'));if(match)add(index,Math.max(0,text.indexOf(action.text))+match.index,'location');}
  }else if(kind==='sceneStates'){
   if(scene.id===a.productionSceneId)add(index,offset>=0?offset:(a.montagePart?.index||0),'environment');
  }else if(kind==='props'||kind==='propStates'){
   const binding=scene.propBindings?.find(b=>b.propId===(kind==='props'?a.id:a.propId));if(binding)add(index,offset>=0?offset:100+(scene.propBindings||[]).indexOf(binding),'prop');
  }
 });
 if(!hits.length&&kind==='scenes'){const index=scenes.findIndex(s=>s.relatedSceneStandardIds?.includes(a.id));add(index,index>=0?(scenes[index].sourceText?.length||0)+1:0,'related-space');}
 hits.sort((a,b)=>a.index-b.index||a.offset-b.offset);return hits[0]||null;
}
export function orderedAssets(p,kind,items=p[kind]||[]){
 return items.map((asset,index)=>({asset,index,appearance:assetAppearance(p,kind,asset)})).sort((a,b)=>(a.appearance?.index??Infinity)-(b.appearance?.index??Infinity)||(a.appearance?.offset??Infinity)-(b.appearance?.offset??Infinity)||a.index-b.index).map(x=>x.asset);
}
export function appearanceLabel(p,kind,a){const hit=assetAppearance(p,kind,a);return hit?'出场 '+hit.sceneId:'未定位出场 · 排在末尾';}
export const scenePresentationVersion='scene-four-views-20261130';
export const sceneSheetLayout='一张横向2×2四视角设定板：左上主视角全景、右上反向全景、左下左侧全景、右下右侧全景。';
export function presentationSummary(kind){
 if(['characters','states'].includes(kind))return '左侧横排：正面、45°侧前、90°纯侧面、背面四个完整全身视图；右侧：大幅面部近景。';
 if(kind==='sceneStates')return sceneSheetLayout+'逐格继承对应场景标准图的机位、空间布局及固定陈设，按本场剧情改变环境状态。';
 if(kind==='scenes')return sceneSheetLayout+'四格均为同一空间，交代出入口、固定陈设与材质，供分集场景逐格继承。';
 return '';
}
export function assetPresentation(kind){
 if(['characters','states'].includes(kind))return '\n【人物资产图强制版式】标准人物与分集人物统一使用一张横向设定板。画面左侧约占三分之二，横向从左到右依次排列四个全身视图：正面、45°侧前、严格90°纯侧面、背面；四个视图高度与人物比例一致，头顶到鞋底完整可见，不得裁切。右侧约占三分之一为独立的大幅面部近景，清楚呈现五官与发型。全图为同一位亚裔人物，五官、脸型、年龄感、体型一致，不能把面部近景缩成小插图，不能只画单人肖像或剧情剧照。背景简洁中性，均匀柔和棚拍光，保持真人韩剧精致摄影质感；不画文字、角度标签、水印或装饰边框。'+(kind==='states'?'\n【分集状态继承】严格依据人物标准图保持身份；发型、服装穿法、眼镜、干湿、污渍、伤势和携带物按当前集数及具体场次的原文与状态字段执行，五个视图保持同一状态。湿发、酒渍或伤痕必须在各个相应可见部位连续一致。不得把标准图服装照搬到分集，不把同一集不同场次或不同状态混入一张图。':'\n【身份标准】五个视图统一采用角色已明确的基础服装，不混入分集变化。');
 if(['scenes','sceneStates'].includes(kind))return '\n【场景资产强制多视角版式】标准场景和分集场景都必须输出'+sceneSheetLayout+'四格大小一致，分格清楚、无文字，使用能交代空间的宽景别与一致的真实镜头尺度。主视角以主要出入口或核心建筑/陈设为锚点建立空间轴线；反向视角从对侧回望同一空间；左、右侧视角从轴线两侧展示同一空间。四格必须是同一个地点的四个不同方向，不能重复同一画面、只改变裁切、拼出四个不同地点，不能只生成单幅全景或单张剧情剧照。各视角中的建筑结构、地面尺度、门窗与出入口、固定陈设、材质和相对位置须能互相对应，保持统一时间和环境状态。室内或室外遵守该资产原文，不因展示反向视角擅自新增房间、楼层或相邻场景。不加入未要求的人物、群演、文字、角度标签、水印或装饰。总体美术母版作用于全部四格。'+(kind==='sceneStates'?'\n【分集场景逐格派生】必须以对应场景标准多视角图作为真实参考。四格的顺序、机位、取景范围、建筑布局与固定陈设逐格对应标准图；只按本集具体分场原文改变昼夜、天气、光线、氛围、积水、破损和当前道具，并将同一变化连续反映到各视角。旧单视角参考只可提供已可见部分的空间和材质依据，不能被当作合格的四视角标准，也不能把单幅构图沿用为本次输出。':'\n【场景标准】完整交代主要空间、出入口、固定陈设及材质，建立可供各集复用的空间基准；不把后续天气变化、剧情破坏或人物动作混入标准。已有参考只继承空间与美术，新输出仍须满足四视角设定板。');
 return '';
}
export function imageReviewChecks(kind){
 const person=['characters','states'].includes(kind),scene=['scenes','sceneStates'].includes(kind);
 return [['ethnicity',person?'人物明确为亚裔':'如有人物入镜，均符合全员亚裔要求'],['identity',person?'五官、脸型、年龄感与体型符合人物身份标准':'主体外形与已绑定标准资产一致'],['style','符合总体美术母版及真人韩剧精致摄影、柔和光色'],['background',person?'简洁中性背景，不混入剧情场景':scene?'空间背景、建筑和陈设符合原文':'背景符合本资产用途与剧情依据'],['state',kind==='states'?'本集服装、发型、干湿、污渍、伤势与携带物符合当前场次':kind==='sceneStates'?'本场昼夜、天气、光线、氛围及道具状态符合原文':kind==='characters'?'基础造型统一，不混入分集变化':'当前状态符合资产设定与原文'],...(person?[['front','左侧第1格：正面全身，头到脚完整'],['angle45','左侧第2格：45°侧前全身，角度准确'],['profile90','左侧第3格：严格90°纯侧面全身'],['back','左侧第4格：背面全身，身份与服装状态一致'],['faceCloseup','右侧大幅面部近景，与四个全身视图是同一人'],['sheetLayout','左四全身横排、右大幅面部近景，五格比例和位置符合要求']]:[]),...(scene?[['sceneLayout','2×2四格：主视角、反向、左侧、右侧，分集图逐格对应标准图'],['sceneGeometry','同一空间四个不同方向，建筑布局、门窗出入口与固定陈设连续一致']]:[])];
}
