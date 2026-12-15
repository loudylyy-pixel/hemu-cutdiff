import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').trim();
const js=['src/timing.js','src/index.js','src/example.js','web/interact.js']
  .map(f=>read(f).replace(/^(?:import |export \{).*?from .*?;\s*$/gm,'').replace(/^export /gm,''))
  .join('\n\n');
const body="(function(){\n'use strict';\n"+js+'\n})();\n';
new Script(body);
const html=read('web/index.html').replace('/*STYLES*/',()=>read('web/style.css'))
   .replace('/*SCRIPT*/',()=>body.replace(/<\/script/ig,'<\\/script'));
const out=fileURLToPath(new URL('index.html',import.meta.url));
writeFileSync(out,html+'\n');
console.log('Built standalone index.html ('+Buffer.byteLength(html)+' bytes)');
