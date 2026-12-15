// Plain text, SRT and WebVTT. Times are integer milliseconds.
export const MAX_LINES = 12000;
export const MAX_BYTES = 8 * 1024 * 1024;

export function decode(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength > MAX_BYTES) throw Error('每个字幕文件不得超过 8 MB。');
  let encoding;
  if (bytes[0] === 255 && bytes[1] === 254) encoding = 'utf-16le';
  if (bytes[0] === 254 && bytes[1] === 255) encoding = 'utf-16be';
  for (const enc of (encoding ? [encoding] : ['utf-8','gb18030'])) {
    try { return new TextDecoder(enc,{fatal:true}).decode(bytes); } catch {}
  }
  throw Error('无法识别编码，请将字幕另存为 UTF-8 后再试。');
}

function time(token) {
  const m = token.match(/^(?:(\d{1,4}):)?([0-5]?\d):([0-5]?\d)(?:[.,](\d{1,3}))?$/);
  if (!m) return NaN;
  return ((Number(m[1] || 0)*60 + +m[2])*60 + +m[3])*1000 + Number((m[4] || '').padEnd(3,'0'));
}

export function stamp(n) {
  const pad = (n,size=2) => String(n).padStart(size,'0');
  return pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+'.'+pad(n%1000,3);
}

function plain(s) {
  return s.replace(/<\/?(?:b|i|u|font|v|c|lang|ruby|rt)(?:[\s.][^>\n]*)?>|<[\d:.]+>|\{\\[^}\n]*\}/ig,'')
    .replace(/&(amp|gt|lt|nbsp);/g, (_,n) => ({amp:'&',lt:'<',gt:'>',nbsp:' '})[n]).trim();
}

export function parse(raw) {
  if (raw.includes('\0') || raw.length > MAX_BYTES) throw Error('请选择 8 MB 以内的纯文本 SRT 或 VTT 文件。');
  const lines = raw.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
  const vtt = /^WEBVTT(?:\s|$)/.test(lines[0].trim());
  let i = 0;
  const rows = [];
  const skip = () => { while (i < lines.length && lines[i].trim()) ++i; };
  if (vtt) {
    ++i;
    while (i < lines.length && lines[i].trim() && !lines[i].includes('-->')) ++i;
  }
  while (i < lines.length) {
    if (!lines[i].trim()) { ++i; continue; }
    if (vtt && /^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[i])) { skip(); continue; }
    let id;
    if (!lines[i].includes('-->') && lines[i+1]?.includes('-->') && (vtt || /^\d+$/.test(lines[i].trim()))) {
      id = lines[i++].trim();
    }
    const t = lines[i].trim().match(/^(\S+?)\s*-->\s*(\S+)(?:[ \t]+.*)?$/);
    if (!t || !(time(t[1])>=0 && time(t[2])>time(t[1]))) {
      throw Error('第 '+(i+1)+' 行不是有效的起止时间，请核对。');
    }
    const start = ++i;
    const text = [];
    while (i < lines.length && lines[i].trim() && !lines[i].includes('-->')) {
      if (/^\d+$/.test(lines[i].trim()) && lines[i+1]?.includes('-->')) {
        if (text.length) break;
        if (!vtt && id!==undefined && Number(lines[i])===Number(id)+1) {
          throw Error('第 '+(i+1)+' 行可能是下一条编号，请在纯数字正文后留一空行，或补全上条正文。');
        }
      }
      text.push(lines[i++].trim());
    }
    const content = plain(text.join('\n'));
    if (!content) throw Error('第 '+start+' 行时间码之后没有正文。');
    if (rows.length >= MAX_LINES) throw Error('每份最多 12,000 条，请分段处理。');
    rows.push({s:time(t[1]), e:time(t[2]), text:content});
  }
  if (!rows.length) throw Error('未读到字幕，请检查 SRT 或 VTT 文件。');
  return rows;
}
