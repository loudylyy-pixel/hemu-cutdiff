#!/usr/bin/env node
import {readFileSync, statSync} from 'node:fs';
import {decode, parse, csv, compare, MAX_BYTES} from './src/index.js';

const args=process.argv.slice(2);
const json=args.includes('--json');
const files=args.filter(s=>s!=='--json');
if(files.length!==2 || files.includes('--help')) {
  console.error('node cli.js OLD.srt NEW.vtt [--json] > report.csv');
  process.exit(files.includes('--help')?0:2);
}
try {
  const [old,current]=files.map(f=>{
    if(!statSync(f).isFile() || statSync(f).size>MAX_BYTES)throw Error('请选择 8 MB 以内的字幕文件。');
    return parse(decode(readFileSync(f)));
  });
  const rows=compare(old,current);
  process.stdout.write(json?JSON.stringify(rows,null,2)+'\n':csv(rows));
} catch(err) {
  console.error(err.message);
  process.exitCode=1;
}
