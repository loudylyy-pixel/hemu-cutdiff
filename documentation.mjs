// Build the public documentation and free demonstration separately.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import './build.mjs';
const page=readFileSync(new URL('index.html',import.meta.url),'utf8');
const destination=new URL('docs/',import.meta.url);
mkdirSync(destination,{recursive:true});
const intro=`<section id="desk" class="wrap desk"><div>
  <span class="eyebrow">开源项目 · MIT 许可</span>
  <h2>一次看懂两份字幕的变化</h2>
  <p>用自带的两份短字幕练习筛选和导出。想接到自己的剪辑流程里，也可以在命令行导出 JSON。</p>
  <div class="deskBtns"><a class="pro" href="https://github.com/loudylyy-pixel/hemu-cutdiff/releases/latest/download/hemu-cutdiff.html">下载离线 HTML</a><a href="https://github.com/loudylyy-pixel/hemu-cutdiff/tree/main/examples" target="_blank" rel="noopener">查看示例 SRT</a></div>
 </div>
 <div class="codeSample"><div class="eyebrow">命令行 · Node.js 18 或更新版本</div><pre><code>node cli.js old.srt new.srt &gt; report.csv
node cli.js old.srt new.srt --json &gt; report.json</code></pre>
 <a href="https://github.com/loudylyy-pixel/hemu-cutdiff#readme" target="_blank" rel="noopener">阅读参数和字段说明 →</a></div></section>`;
const html=page
.replace(/<section id="desk"[\s\S]*?<\/section>/,()=>intro)
.replace('双语离线版','离线与命令行')
.replace('若要把两种语言对齐到同一版视频，可看下方的时间轴演示。','不同语言需要另用时间轴对齐工具。')
.replace(/<a href="https:\/\/xiaostarfire\.com[^>]*>浏览店铺<\/a>/,'<a href="https://github.com/loudylyy-pixel/hemu-cutdiff/blob/main/LICENSE">开源许可</a>')
.replace('</style>','.codeSample{min-width:0}.codeSample pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#b8f6dc;font: .86rem/2 var(--mono);border-radius:10px;background:#15132a;padding:18px}.codeSample a{font-size:.9375rem;color:#e0dbff}</style>');
if(/xiaostarfire|付费|¥|浏览店铺|双语离线版|bilibili/i.test(html))throw Error('Documentation must only link to free project resources');
writeFileSync(new URL('index.html',destination),html);
writeFileSync(new URL('.nojekyll',destination),'');
console.log('Project documentation built.');
