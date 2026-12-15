import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decode,parse,compare,csv,range,stamp,cell} from '../src/index.js';
import {oldCut,newCut} from '../src/example.js';

const rows=strings=>strings.map((text,i)=>({s:1000+i*2300,e:2900+i*2300,text}));
const diff=(a,b)=>compare(rows(a),rows(b));
const kinds=r=>r.map(x=>x.kind);

test('the example changes exactly one departure time and one text plus a merge, insertion and removal',()=>{
  for(const [key,source] of [['before',oldCut],['after',newCut]]) {
    const text=readFileSync(new URL('../examples/'+key+'.srt',import.meta.url));
    assert.deepEqual(parse(decode(text)),source);
  }
  const r=compare(oldCut,newCut);
  assert.deepEqual(kinds(r),['same','digits','shift','join','added','edit','shift','shift','removed']);
  assert.equal(r.filter(x=>x.review).length,5);
  assert.equal(r.filter(x=>x.numeric).length,1);
  assert.equal(r[2].shift,300);
  assert.equal(r[3].ni,2);
  assert.equal(r[8].i,5);
  assert.equal(r[8].j,null);
  assert.equal(stamp(r[1].startA),'00:00:03.000');
  assert.equal(range(3,2),'4–5');
});

test('unchanged repeated lines can be compared to themselves',()=>{
  assert.deepEqual(kinds(diff(['开门','对','对'],['开门','对','对'])),['same','same','same']);
});
test('a missing yes must not automatically grab another yes',()=>{
  const r=diff(['对','开门','对'],['开门','对']);
  assert.deepEqual(kinds(r),['shift','uncertain','uncertain','uncertain']);
  assert.ok(r.filter(x=>x.kind==='uncertain').every(x=>x.review&&!(x.ni&&x.nj)));
});
test('order changes do not cascade to all later lines',()=>{
  const r=diff(['海','山','风','云','雾'],['山','风','海','云','雾']);
  assert.deepEqual(kinds(r),['shift','shift','moved','same','same']);
  assert.equal(r[2].i,0);
});
test('one-to-many edits and their inverses remain manual',()=>{
  const s=['听一听风，','慢一点，','再慢一点。'];
  assert.deepEqual(kinds(diff(s,[s.join('')])),['join']);
  assert.deepEqual(kinds(diff([s.join('')],s)),['split']);
  const foreign=diff(['a red apple'],['a red','apple']);
  assert.deepEqual(kinds(foreign),['split']);
  assert.equal(foreign[0].review,true);
});
test('a mirrored edit never counts as reusable',()=>{
  assert.equal(diff(['时速 50 公里'],['时速 60 公里'])[0].kind,'digits');
  assert.equal(diff(['这里 1.5%'],['这里 15%'])[0].numeric,true);
  assert.equal(diff(['调高 -4°C'],['调高 4°C'])[0].numeric,true);
  assert.equal(diff(['看着\n一个方向'],['看着 一个方向'])[0].kind,'layout');
});
test('CSV neutralizes formulas, preserves quotes, wraps, and zero times',()=>{
  const r=compare([],[{s:0,e:1050,text:'=sum(1,2) "ok"\n第二行'}]);
  const body=csv(r);
  assert.match(body,/^﻿"/);
  assert.ok(body.includes('"00:00:00.000"'));
  assert.ok(body.includes('"\u0027=sum(1,2) ""ok""\n第二行"'));
  for(const bad of ['\t+3','  @foo','-5','＝23','\n=9'])assert.equal(cell(bad)[1],"'");
});
test('format handling and bad input',()=>{
  assert.equal(decode(Buffer.from('\ufeff文档','utf16le')),'文档');
  assert.equal(decode(Buffer.from([0xd6,0xd0,0xce,0xc4])),'中文');
  assert.equal(parse('WEBVTT\n\nNOTE abc\n\nab-01\n00:02.01 --> 00:04.002 line:20%\n<i>你好</i>\n')[0].s,2010);
  assert.throws(()=>parse('1\n00:00:02,500 --> 00:00:02,100\nbad'));
  assert.throws(()=>parse('1\n00:00:02,500 --> 00:00:03,100\n2\n00:00:04,100 --> 00:00:06,100\nthird'));
  assert.throws(()=>parse(''));
  assert.throws(()=>compare([],[{s:0,e:0,text:'xx'}]));
  assert.throws(()=>compare([],new Array(12001)));
});
test('a repeated fragment cannot cause content loss across random edits',()=>{
  let state=23;
  const rand=()=>((state=state*16807%2147483647)/2147483647);
  for(let trial=0;trial<500;trial++){
    const base=Array.from({length:1+Math.floor(rand()*90)},(_,i)=>rand()<.23?'好的。':('海风吹过第'+i+'个码头。'));
    const a=rows(base.filter(()=>rand()>.11));
    const b=rows(base.filter(()=>rand()>.12).flatMap(s=>rand()<.2?[s.slice(0,2),s.slice(2)]:[s]).reverse());
    const out=compare(a,b);
    for(const [arr,idx,num] of [[a,'i','ni'],[b,'j','nj']]){
      const actual=out.flatMap(r=>Array.from({length:r[num]},(_,i)=>i+r[idx])).sort((a,b)=>a-b);
      assert.deepEqual(actual,arr.map((_,i)=>i));
    }
    for(const r of out)if(!r.review)assert.equal(r.from,r.to);
  }
});
test('12,000 cues and many repeated timings',()=>{
  const a=rows(Array.from({length:12000},(_,i)=>'clip'+i));
  assert.equal(compare(a,a.map(r=>({...r,s:r.s+30,e:r.e+30}))).filter(r=>r.kind==='shift').length,a.length);
});
