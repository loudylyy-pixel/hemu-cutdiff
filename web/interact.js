// Only text nodes hold file content. No remote assets or uploads.
const el = id => document.getElementById(id);
function piece(tag, klass='', text='') {
  const out=document.createElement(tag);
  if(klass)out.className=klass;
  if(text)out.textContent=text;
  return out;
}
const versions=['旧版','新版'];
const filters={review:r=>r.review,number:r=>r.numeric,time:r=>r.kind==='shift',all:()=>true};
const tabs=[...document.querySelectorAll('#filters button')];
const buttons=tabs.map(t=>t.appendChild(piece('b')));
const advice={
  digits:'逐位核对数字、符号和单位，再改译文。',
  moved:'在新镜头里确认说话人和上下文。',
  layout:'核对换行、空格和屏幕断点。',
  edit:'可能改了措辞。先确认是同一句，再改译文。',
  join:'按新版的整句连读，删去多余断点。',
  split:'对照新时码切开译文，检查每段阅读速度。',
  added:'确认新增内容，或在旧版中找相近的台词。',
  removed:'先核对是否删镜头，暂留旧译备查。',
  uncertain:'有重复台词，请按画面认领对应句。',
  same:'时码和正文一致。'
};
let pair=[null,null],records=[],visible=[],filter='review',page=0,example=false,epoch=0;
const limit=20;
const versionsRead=[0,0];
const short=t=>stamp(t).replace(/^00:/,'');
const hint=(value,same)=>value===0?same:(value<0?'提前 ':'推迟 ')+(Math.abs(value)/1000).toFixed(3).replace(/0+$/,'').replace(/\.$/,'')+' 秒';
function side(record,i){
  const {i:a,j:b,ni,nj,startA,startB,endA,endB,from,to}=record;
  const [txt,s,e,k,n,opposite]=i?[to,startB,endB,b,nj,from]:[from,startA,endA,a,ni,to];
  const div=piece('div','line');
  const t=piece('time');
  t.append(piece('span','pre',versions[i]));
  if(!n){ t.append('—'); div.append(t);return div; }
  t.append(piece('small','','#'+range(k,n)),' '+short(s)+' – '+short(e));
  div.append(t);
  if(!record.numeric){div.append(txt);return div;}
  const other=numbers(opposite);
  let cursor=0,slot=0;
  for(const m of txt.matchAll(/[+\-−＋－]?[0-9０-９]+(?:[.．,，][0-9０-９]+)*[%％]?/gu)){
    div.append(txt.slice(cursor,m.index));
    if(m[0].normalize('NFKC')!==other[slot++])div.append(piece('mark','mark',m[0]));
    else div.append(m[0]);
    cursor=m.index+m[0].length;
  }
  div.append(txt.slice(cursor));
  return div;
}
function render(){
  const keyword=normalized(el('term').value).toLowerCase();
  const matching=keyword?records.filter(r=>[r.from,r.to].some(s=>normalized(s).toLowerCase().includes(keyword))):records;
  visible=matching.filter(filters[filter]);
  tabs.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(b.dataset.type===filter));
    buttons[i].textContent=matching.filter(filters[b.dataset.type]).length;
  });
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/limit)-1));
  const offset=page*limit,end=Math.min(offset+limit,visible.length);
  const list=document.createDocumentFragment();
  if(!visible.length) {
    const msg=keyword?'当前筛选中没有匹配的台词。':filter==='review'?'没有需要核对的分组，可切换到“全部”复查原文。':'这个分类暂时没有记录。';
    const state=piece('div','empty',msg),reset=piece('button','',keyword?'清除搜索':'查看全部');
    reset.onclick=()=>{if(!keyword)filter='all';el('term').value='';page=0;render()};
    state.append(reset);list.append(state);
  }
  for(const r of visible.slice(offset,end)){
    const row=piece('article','row');
    const text=r.kind==='shift'?'起点'+hint(r.shift,'不变')+'，终点'+hint(r.endB-r.endA,'不变')+'。':advice[r.kind];
    row.append(piece('span','kind '+r.kind,labels[r.kind]),side(r,0),side(r,1),piece('div','rev',text));
    list.append(row);
  }
  el('rows').replaceChildren(list);
  el('counter').textContent=visible.length?'第 '+(offset+1)+'–'+end+' 组，共 '+visible.length+' 组':'共 0 组';
  el('previous').disabled=offset===0;
  el('next').disabled=end===visible.length;
}
function plot(){
  const graph=el('strip');
  const w=graph.clientWidth,h=graph.clientHeight;
  if(!w||!h||!pair.every(Boolean))return;
  const scale=Math.min(3,window.devicePixelRatio||1);
  graph.width=w*scale;graph.height=h*scale;
  const g=graph.getContext('2d');if(!g)return;
  g.scale(scale,scale);
  let max=1;
  for(const item of pair)for(const c of item.track)max=Math.max(max,c.e);
  const req=new Set();
  for(const r of records)if(r.review){
    for(let k=0;k<r.ni;k++)req.add(pair[0].track[r.i+k]);
    for(let k=0;k<r.nj;k++)req.add(pair[1].track[r.j+k]);
  }
  for(let k=0;k<2;k++){
    const y=k?22:3;
    g.fillStyle='#ffffff17';g.fillRect(0,y,w,13);
    for(const risk of [false,true])for(const c of pair[k].track){
      if(req.has(c)!==risk)continue;
      g.fillStyle=risk?'#ffc27e':k?'#7fdfc1':'#b2a3ff';
      g.fillRect(c.s*w/max,y,Math.max(1,(c.e-c.s)*w/max-1),13);
    }
  }
}
function problem(message=''){
  el('error').textContent=message;
  el('error').hidden=!message;
}
function update(next,isSample){
  const rows=next.every(Boolean)?compare(next[0].track,next[1].track):[];
  pair=next;records=rows;example=isSample;visible=[];page=0;
  problem();el('term').value='';
  pair.forEach((item,i)=>{
    const label=item?item.name:'选择'+versions[i]+'字幕';
    el('name'+i).textContent=label;
    el('slot'+i).title=item?('重新选择 · '+label):label;
    el('desc'+i).textContent=item?item.track.length+' 条 · '+short(item.track.reduce((max,r)=>Math.max(max,r.e),0)):'SRT / VTT';
  });
  el('tip').textContent=example?'正在预览示例。选入自己的文件会同时清除两份示例。':
    !pair.some(Boolean)?'分别点击或拖入新旧两版 SRT 或 VTT，所有计算在本机完成。':
    !pair.every(Boolean)?'还差一份'+versions[pair[0]?1:0]+'字幕，选好后会自动对比。':'按新版顺序显示。没有匹配项的旧版台词放在最后。';
  el('results').hidden=!records.length;
  el('swap').disabled=!pair.some(Boolean);
  el('clear').disabled=!pair.some(Boolean);
  if(!records.length)return;
  const review=records.filter(filters.review).length,numeric=records.filter(filters.number).length;
  filter=review?'review':'all';
  el('mode').textContent=(example?'《清晨的电车》示例':'本机对比')+' · 共 '+records.length+' 组';
  el('summary').textContent=review?(review+' 组需核对，'+(numeric?numeric+' 组数字有变':'未检出数字变化')):
    records.every(r=>r.kind==='same')?'时码和正文一致':'仅发现时码调整';
  plot();render();
}
function demo(){
  epoch++;
  update([{name:'电车 · 初剪.srt',track:oldCut},{name:'电车 · 定剪.srt',track:newCut}],true);
}
async function accept(files,index){
  if(!files.length)return;
  const turn=epoch;
  const affected=files.length===2?[0,1]:[index];
  const tickets=affected.map(i=>++versionsRead[i]);
  const current=()=>turn===epoch&&affected.every((v,k)=>tickets[k]===versionsRead[v]);
  try{
    if(files.length>2)throw Error('一次最多放入两份字幕。');
    const result=await Promise.all(files.map(async f=>{
      if(!/\.(srt|vtt)$/i.test(f.name))throw Error('请使用 .srt 或 .vtt 字幕。');
      if(f.size>MAX_BYTES)throw Error('单个文件请控制在 8 MB 以内。');
      try{return {name:f.name,track:parse(decode(await f.arrayBuffer()))};}
      catch(err){throw Error(f.name+' 读取失败。'+err.message);}
    }));
    if(!current())return;
    const next=example?[null,null]:pair.slice();
    if(result.length===2)next.splice(0,2,...result);else next[index]=result[0];
    update(next,false);
    if(result.length===2)el('tip').textContent='两份字幕按拖入顺序载入。若顺序有误，请点“交换版本”。';
  }catch(err){if(current())problem(err.message+' 原有内容未更改。');}
}
function download(items,scope){
  if(!items.length)return;
  const a=piece('a');
  const url=URL.createObjectURL(new Blob([csv(items)],{type:'text/csv;charset=utf-8'}));
  a.href=url;
  a.download=pair[1].name.replace(/\.(srt|vtt)$/i,'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,48)+'-改版清单-'+scope+'.csv';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('outdialog').close();
}
for (const i of [0,1]) {
  const target=el('slot'+i),file=el('file'+i);
  target.onclick=()=>file.click();
  file.onchange=()=>{const fs=[...file.files];file.value='';accept(fs,i)};
  target.ondragover=e=>{e.preventDefault();target.classList.add('over')};
  target.ondragleave=()=>target.classList.remove('over');
  target.ondrop=e=>{e.preventDefault();target.classList.remove('over');accept([...e.dataTransfer.files],i)};
}
for (const k of ['dragover','drop'])window.addEventListener(k,e=>{
  if(e.dataTransfer?.types.includes('Files'))e.preventDefault();
});
el('swap').onclick=()=>{epoch++;update([pair[1],pair[0]],example)};
el('clear').onclick=()=>{epoch++;update([null,null],false);el('slot0').focus()};
el('sample').onclick=demo;
tabs.forEach(b=>b.onclick=()=>{filter=b.dataset.type;page=0;render()});
el('term').oninput=()=>{page=0;render()};
for(const direction of [-1,1])el(direction<0?'previous':'next').onclick=()=>{
  page+=direction;render();el('filters').scrollIntoView({block:'start'});
};
el('export').onclick=()=>{
  el('prompt').textContent='当前筛选 '+visible.length+' 组，包含其他页。全部记录共 '+records.length+' 组。';
  el('current').disabled=!visible.length;
  el('outdialog').showModal();
};
el('dismiss').onclick=e=>{e.preventDefault();el('outdialog').close()};
el('current').onclick=()=>download(visible,'筛选');
el('entire').onclick=()=>download(records,'全部');
if(typeof ResizeObserver!=='undefined')new ResizeObserver(plot).observe(el('strip'));
else window.addEventListener('resize',plot);
demo();
