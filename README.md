# 合幕改版清单 · Hemu CutDiff

同一段片子重新剪过，翻译需要知道**哪几句动了，改在什么时间**。用旧版和新版的同语言字幕生成带时码的清单。在浏览器本机计算，也可用 Node.js 批量导出。无需注册、上传或安装依赖。

[在线试用](https://lengzhan-tools.lolouloudyloudy.chatgpt.site/) · [下载单文件网页版](https://github.com/loudylyy-pixel/hemu-cutdiff/releases/latest/download/hemu-cutdiff.html) · [看两版示例](examples) · [报告问题](https://github.com/loudylyy-pixel/hemu-cutdiff/issues)

Local, dependency-free subtitle change lists for post-production. Compare two cuts of the **same language** in SRT or WebVTT. Review edits, number changes, splits, joins, reorders and time shifts, then export CSV or JSON. The interface is in Simplified Chinese.

## 一分钟试用

1. 下载 HTML 后在桌面浏览器打开。页面自带一对短片字幕，点“数字变化”就能看到发车时间从 6:30 改到了 6:50。
2. 分别选择旧版和新版 SRT 或 VTT。放入第一份文件，示例就会一起清空。拖入两份后请核对顺序。
3. 在“需核对”里检查改词、拆句和合句。用“仅调时”把同词调时的记录分出来。搜索框同时搜索两个版本。
4. 点“导出清单”。可选当前筛选范围的所有页，或不筛选的全部记录。先核对文件内容，再分享给协作者。

| 自带样片 | 比对结果 | 建议 |
| --- | --- | --- |
| 两版第 2 句 | 6:30 → 6:50，起点推迟 450 毫秒 | 对照原片更正译文里的时间 |
| 旧 4–5 → 新 4 | 两句合成一句 | 调整译文断点 |
| 新版第 5 句 | 摊主朝我们挥了挥手。 | 检查是否需要补译 |
| 旧版第 6 句 | 今天的豆浆有点甜。 | 核实是否删镜头 |
| 旧 7 → 新 6 | 城市 → 小城 | 确认修改后的语义 |

9 条旧字幕与 8 条新字幕共分为 9 组，5 组需核对，3 组仅调时，1 组未变。数字变化是核对项的子集。

![新旧字幕示例中，台词由 6:30 改为 6:50，入点后移 450 毫秒、出点后移 250 毫秒。](figures/example.png)

## 命令行与二次开发

需 Node.js 18 或更高版本。以下操作在项目目录运行，无需 npm install。

```sh
node cli.js examples/before.srt examples/after.srt > report.csv
node cli.js examples/before.srt examples/after.srt --json > report.json
node --test
node build.mjs
```

```js
import {readFileSync} from 'node:fs';
import {parse,decode,compare,csv} from './src/index.js';
const read=f=>parse(decode(readFileSync(f)));
const changes=compare(read('examples/before.srt'),read('examples/after.srt'));
process.stdout.write(csv(changes.filter(row=>row.review)));
```

网页由 `web/` 和 `src/` 生成。运行构建后直接打开 `index.html`。测试包含重复短句、换序、改数字、CSV 引号与公式前缀处理、500 轮有固定种子的随机编辑，以及 12,000 条样本。

### 读懂输出

- JSON 中 `i, j` 是两版从 0 开始的位置，缺失为 null。`ni, nj` 是组内条数。CSV 和界面按文件中的出现顺序从 1 计数，不依赖 SRT 的序号字段。
- `startA, endA, startB, endB` 与 `shift` 都是整数毫秒。偏移量为新版起点减旧版起点。正文用 `from, to` 表示。
- 先标记两侧唯一的相同台词，用最长递增子序列找出一组可能的换序片段。再尝试连续二至三句的精确拆合、数字替换和局部双向相似度匹配。相似线索都留给人工决定。
- 在重剪稿中，重复的“好”不会简单按第一次出现配对。无法判断的记录分列为“重复待认”。旧版未匹配的句子放在末尾。
- CSV 为带 BOM 的 UTF-8，文本字段对常见公式前缀加单引号。需要完整原文时优先用 JSON。处理不受信任的字幕时请用表格软件的文本导入功能。

### 适用范围

仅比较字幕文本与时间，不解析视频画面和说话人，不进行翻译或语音识别。建议每份一个语言、同一条字幕轨、按播放顺序排列。无法推断大幅改写、复杂多对多拆合、所有数字写法或镜头的真实对应关系。工具不会自行覆盖源文件。

每份最多 8 MB、12,000 条。建议 UTF-8，也能读取带 BOM 的 UTF-16 和部分 GB18030。忽略常见样式标记与位置。时间非法或缺少正文会提示核查。报告含原始台词，分享前请脱敏。反馈只需给出可复现的虚构片段，避免上传未公开的客户文件。

## 许可与说明

代码与原创示例按 [MIT](LICENSE) 许可开放。由棱栈工具社使用 AI 辅助开发和测试。网页底部另有自有双语离线软件的产品介绍，使用此工具的全部功能均免费。
