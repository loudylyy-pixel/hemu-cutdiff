import {stamp, MAX_LINES} from './timing.js';
export {stamp, parse, decode, MAX_BYTES, MAX_LINES} from './timing.js';

export const labels = {
  same:'未变', shift:'调时', moved:'换序', layout:'排版', edit:'改词', digits:'数字变化',
  join:'合句', split:'拆句', added:'新版独有', removed:'旧版独有', uncertain:'重复待认'
};
export const normalized = s => s.normalize('NFC').replace(/\s+/gu,' ').trim();
const numbers = s => s.normalize('NFKC').match(/[+−-]?\d+(?:[.,]\d+)*%?/gu) || [];
const shape = s => s.normalize('NFKC').replace(/[+−-]?\d+(?:[.,]\d+)*%?/gu,'#');
const compressed = s => s.replace(/\s+/gu,'');
const has = (map,key) => map.get(key)?.length || 0;
function indexOfKeys(keys) {
  const map = new Map();
  keys.forEach((s,i) => {
    if (!s) return;
    if (!map.has(s)) map.set(s,[]);
    map.get(s).push(i);
  });
  return map;
}
function grams(key) {
  const t = Array.from(compressed(key).toLowerCase());
  const set = new Set();
  for (let i=1; i<t.length; i++) set.add(t[i-1]+t[i]);
  return set;
}
function overlap(a,b) {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const p of a) if (b.has(p)) ++intersection;
  return 2*intersection/(a.size+b.size);
}

// Mark one minimal set of order changes among exact anchors. Absolute times
// can shift after a cut, and must never be used to break a text tie.
function ordered(links) {
  const seq = links.filter(Boolean);
  const tails=[], stored=[], prev=[];
  for (let i=0; i<seq.length; ++i) {
    let l=0,r=tails.length;
    while (l<r) {
      const m=(l+r)>>1;
      if (tails[m]<seq[i].i) l=m+1; else r=m;
    }
    prev[i]=l?stored[l-1]:-1;
    stored[l]=i;
    tails[l]=seq[i].i;
  }
  const chosen=new Set();
  for (let k=stored.at(-1);k>=0;k=prev[k]) chosen.add(seq[k]);
  return chosen;
}

function candidates(keys,taken,one,two) {
  const result=[];
  for (let i=0; i<keys.length; i++) {
    if (taken[i]) continue;
    let txt=compressed(keys[i]);
    for (let len=2; len<=3 && i+len<=keys.length; ++len) {
      if (taken[i+len-1]) break;
      txt+=compressed(keys[i+len-1]);
      if (txt.length>=4 && txt.length<=1000 && has(one,txt)===1 && !has(two,txt)) {
        result.push({i,len,j:one.get(txt)[0]});
      }
    }
  }
  // Reject duplicate candidates for the same whole line or any overlapping
  // fragment. "A BC" and "AB C" could otherwise eat a neighbouring edit.
  const countPart=new Map(),countWhole=new Map();
  const add=(map,x)=>map.set(x,(map.get(x)||0)+1);
  for(const p of result){
    add(countWhole,p.j);
    for(let a=0;a<p.len;a++)add(countPart,p.i+a);
  }
  return result.filter(p=>{
    if(countWhole.get(p.j)>1) return false;
    for(let a=0;a<p.len;a++) if(countPart.get(p.i+a)>1) return false;
    return true;
  });
}

export function compare(before,after) {
  for (const track of [before,after]) {
    if (!Array.isArray(track) || track.length>MAX_LINES) throw Error('每版最多 12,000 条。');
    if (track.some(r=>!r || typeof r.text!=='string' || !r.text.trim() || !Number.isSafeInteger(r.s) ||
      !Number.isSafeInteger(r.e) || r.s<0 || r.s>=r.e)) throw Error('存在空白正文或无效时间。');
  }
  const a=before.map(r=>normalized(r.text)), b=after.map(r=>normalized(r.text));
  const ai=indexOfKeys(a),bi=indexOfKeys(b);
  const old=Array(a.length).fill(null),cur=Array(b.length).fill(null);
  const moved=new Set();
  const reserve=(i,j,ni,nj,type)=>{
    if (old.slice(i,i+ni).some(Boolean) || cur.slice(j,j+nj).some(Boolean)) return;
    const p={i,j,ni,nj,type};
    old.fill(p,i,i+ni);
    cur.fill(p,j,j+nj);
  };
  // Identical tracks need no work, even if lines contain repeated phrases.
  if (a.length === b.length && before.every((x,k)=>x.s===after[k].s && x.e===after[k].e && x.text===after[k].text)) {
    before.forEach((_,i)=>reserve(i,i,1,1,'exact'));
  }
  // On a recut keep repeats for review. Never pair by first occurrence.
  for(const [key,positions] of ai) {
    if(positions.length===1 && has(bi,key)===1) reserve(positions[0],bi.get(key)[0],1,1,'exact');
  }
  const monotonic=ordered(cur);
  cur.forEach(p=>{if(p&&!monotonic.has(p))moved.add(p)});

  const ac=indexOfKeys(a.map(compressed)), bc=indexOfKeys(b.map(compressed));
  const joins=candidates(a,old,bc,ac),splits=candidates(b,cur,ac,bc);
  for(const {i,j,len} of joins)reserve(i,j,len,1,'join');
  for(const {i,j,len} of splits)reserve(j,i,1,len,'split');

  // Numeric-template matches are still manual candidates, even if all the
  // surrounding letters are equal. Counts, dates and signs matter.
  const numA=indexOfKeys(a.map(shape)),numB=indexOfKeys(b.map(shape));
  for(const [key,v] of numA){
    if (!key.includes('#') || v.length!==1 || has(numB,key)!==1) continue;
    const i=v[0],j=numB.get(key)[0];
    if(!old[i]&&!cur[j]&&numbers(a[i]).join('|')!==numbers(b[j]).join('|'))reserve(i,j,1,1,'digits');
  }
  // A similarity hint needs a unique mutual best match in a short window
  // around a known neighbour. This hint is never eligible for auto-apply.
  const prev=new Int32Array(b.length).fill(-1),next=new Int32Array(b.length).fill(-1);
  let edge=-1;
  for(let j=0;j<b.length;j++){
    if(cur[j])edge=j;
    else if(edge!==-1&&j-edge<=6)prev[j]=cur[edge].i+cur[edge].ni-1+j-edge;
  }
  edge=-1;
  for(let j=b.length-1;j>=0;j--){
    if(cur[j])edge=j;
    else if(edge!==-1&&edge-j<=6)next[j]=cur[edge].i-(edge-j);
  }
  const ambiguous=(key)=>has(ai,key)>1||has(bi,key)>1;
  const optA=new Map(),optB=new Map(),cache=new Map();
  function score(map,id,other,n){
    const best=map.get(id);
    if(!best||n>best.n)map.set(id,{other,n,second:best?.n||0});
    else best.second=Math.max(best.second,n);
  }
  for(let j=0;j<b.length;j++){
    if(cur[j]||ambiguous(b[j])||b[j].length>800)continue;
    const near=new Set();
    for(const at of [prev[j],next[j],j])if(at>=0){
      for(let i=Math.max(0,at-2);i<=Math.min(a.length-1,at+2);i++)near.add(i);
    }
    const right=grams(b[j]);
    for(const i of near){
      if(old[i]||ambiguous(a[i])||a[i].length>800)continue;
      if(!cache.has(i))cache.set(i,grams(a[i]));
      const n=overlap(cache.get(i),right);
      if(n>=.4){score(optA,i,j,n);score(optB,j,i,n)}
    }
  }
  for (const [j,y] of optB) {
    const x=optA.get(y.other);
    if (x?.other===j && y.n>=.57 && y.n-y.second>=.12 && x.n-x.second>=.12) {
      reserve(y.other,j,1,1,'edit');
    }
  }
  const out=[];
  function append(p) {
    const {i,j,ni,nj,type}=p;
    const left=before.slice(i,i+ni),right=after.slice(j,j+nj);
    const from=left.map(r=>r.text).join('\n'),to=right.map(r=>r.text).join('\n');
    const numeric=!!(ni&&nj&&numbers(from).join('|')!==numbers(to).join('|'));
    const shift=ni&&nj?right[0].s-left[0].s:null;
    let kind=type;
    if(type==='exact'){
      kind=moved.has(p)?'moved':from!==to?'layout':shift||left[0].e!==right[0].e?'shift':'same';
    }else if(type==='edit'&&numeric)kind='digits';
    const review=kind!=='shift'&&kind!=='same';
    out.push({i:ni?i:null,j:nj?j:null,ni,nj,kind,review,numeric,shift,from,to,
      startA:left[0]?.s??null,endA:left.at(-1)?.e??null,
      startB:right[0]?.s??null,endB:right.at(-1)?.e??null});
  }
  for(let j=0;j<b.length;j++){
    const p=cur[j];
    if(p&&p.j===j)append(p);
    if(!p)append({i:0,j,ni:0,nj:1,type:ambiguous(b[j])?'uncertain':'added'});
  }
  for(let i=0;i<a.length;i++)if(!old[i]){
    append({i,j:0,ni:1,nj:0,type:ambiguous(a[i])?'uncertain':'removed'});
  }
  return out;
}

export function range(i,n) {
  return n?(String(i+1)+(n>1?'–'+String(i+n):'')):'';
}
export function cell(value) {
  let s=String(value??'');
  if(/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function csv(rows) {
  const time=t=>t==null?'':stamp(t);
  const header=['核查项','需人工核对','数字差异','旧序号','新版序号','旧开始','旧结束','新版开始','新版结束','新起点减旧起点(ms)','旧文','新文'];
  const data=rows.map(r=>[labels[r.kind],r.review?'是':'否',r.numeric?'是':'',range(r.i,r.ni),range(r.j,r.nj),
    time(r.startA),time(r.endA),time(r.startB),time(r.endB),r.shift,r.from,r.to]);
  return '\uFEFF'+[header,...data].map(row=>row.map(c=>typeof c==='number'?String(c):cell(c)).join(',')).join('\r\n')+'\r\n';
}
