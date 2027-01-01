// Turns written words into words that sound right when read aloud. Draws nothing, so `node --test` can check it.
const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const GROUPS = ['', ' nghìn', ' triệu', ' tỷ'];
const UNITS = { KB: 'ki lô bai', MB: 'mê ga bai', GB: 'gi ga bai', ms: 'mi li giây', s: 'giây', px: 'pích xeo', km: 'ki lô mét', kg: 'ki lô gam' };
const FILES = 'mjs|cjs|js|jsx|ts|tsx|css|html|json|jsonl|md|py|ps1|sh|png|jpg|jpeg|svg|txt|yml|yaml|sqlite|sql|exe|zip';

function threeDigits(n, lead) {
  const [h, t, u] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
  return [
    (h || lead) && `${DIGITS[h]} trăm`,
    t > 1 ? `${DIGITS[t]} mươi` : t === 1 ? 'mười' : (h || lead) && u ? 'lẻ' : '',
    u && (t > 1 && u === 1 ? 'mốt' : t && u === 5 ? 'lăm' : DIGITS[u]),
  ].filter(Boolean).join(' ');
}
export function numberInWords(digits) {
  const plain = String(digits);
  if (plain.length > 12 || (plain.length > 1 && plain.startsWith('0'))) return [...plain].map((d) => DIGITS[d]).join(' ');
  if (Number(plain) === 0) return DIGITS[0];
  const groups = [];
  for (let rest = Number(plain); rest > 0; rest = Math.floor(rest / 1000)) groups.push(rest % 1000);
  return groups.map((g, i) => g && `${threeDigits(g, i < groups.length - 1)}${GROUPS[i]}`).filter(Boolean).reverse().join(' ');
}

const alone = (pattern, flags = 'gu') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, flags);
const day = (d, m, y) => `${Number(d)} tháng ${Number(m)}${y ? ` năm ${y}` : ''}`;

export function forEars(text) {
  return String(text ?? '').normalize('NFC')
    .replace(/https?:\/\/\S+/g, 'đường dẫn ở khung chat')
    .replace(/\p{Extended_Pictographic}|\uFE0F|[*#`"“”«»]/gu, '')
    .replace(alone('(\\d{1,2})/(\\d{1,2})/(\\d{4})'), (_, d, m, y) => day(d, m, y))
    .replace(/(ngày|sáng|trưa|chiều|tối|hôm) (\d{1,2})\/(\d{1,2})(?![\d/])/giu, (_, word, d, m) => `${word} ${day(d, m)}`)
    .replace(alone('(\\d+)/(\\d+)'), '$1 trên $2')
    .replace(alone('(?:[A-Za-z]:)?[\\w.~-]*(?:[\\\\/][\\w.-]+)+[\\\\/]?'), (all) => (/[.:]|[\\/].*[\\/]/.test(all) ? all.split(/[\\/]/).filter(Boolean).pop() : all.replace(/[\\/]/g, ' ')))
    .replace(alone(`([\\w-]+(?:\\.[\\w-]+)*)\\.(?:${FILES})`), '$1')
    .replace(alone('(?=[0-9a-f]*\\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}'), 'mã ở khung chat')
    .replace(alone('([01]?\\d|2[0-3]):([0-5]\\d)(?::[0-5]\\d)?'), (_, h, m) => `${Number(h)} giờ${Number(m) ? ` ${Number(m)}` : ''}`)
    .replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (all) => all.replaceAll('.', ''))
    .replace(/(\d)\s?(?:đ|₫|vnđ|vnd)(?![\p{L}\p{N}])/giu, '$1 đồng')
    .replace(/(\d)\s?%/g, '$1 phần trăm')
    .replace(new RegExp(`(\\d)\\s?(${Object.keys(UNITS).join('|')})(?![\\p{L}\\p{N}])`, 'gu'), (_, d, unit) => `${d} ${UNITS[unit]}`)
    .replace(/(\d),(?=\d)/g, '$1 phẩy ')
    .replace(/(\d)\.(?=\d)/g, '$1 chấm ')
    .replace(/(\d)\s?[-–]\s?(?=\d)/g, '$1 đến ')
    .replace(/\d+/g, (all) => ` ${numberInWords(all)} `)
    .replace(/\s*(?:→|=>|->)\s*/g, ', ').replace(/&/g, ' và ').replace(/[_|~<>{}[\]\\^/]/g, ' ')
    .replace(/[()]/g, ', ').replace(/\s*…/g, '.')
    .replace(/[ \t]+/g, ' ').replace(/ ([,.!?;:])/g, '$1').replace(/,(?:\s*,)+/g, ',').replace(/,\s*(?=[.!?;:])/g, '')
    .trim();
}

const LONGEST = 170;
const FIRST = 60;
function cutLong(sentence) {
  if (sentence.length <= LONGEST) return [sentence];
  const window = sentence.slice(0, LONGEST);
  const cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; ')) + 1 || window.lastIndexOf(' ') || LONGEST;
  return [sentence.slice(0, cut).trim(), ...cutLong(sentence.slice(cut).trim())];
}
/** Nobody hears anything until the first breath is ready, so it ends at the first pause. */
function cutFirst(sentence) {
  const pause = sentence.length > FIRST ? sentence.slice(25).search(/[,;:] /) : -1;
  return pause < 0 || pause + 26 > LONGEST ? cutLong(sentence) : [sentence.slice(0, pause + 26), ...cutLong(sentence.slice(pause + 26).trim())];
}
const withEnd = (line) => (/[.!?:;,]$/.test(line) ? line : `${line}.`);

/**
 * What to read, a breath at a time. The first breath is short, so the voice starts soon. Long answers stop early; the rest is there to read.
 * @returns {{shown: string, said: string}[]} the words as written, and as they should sound
 */
export function pieces(text, most = 700) {
  const sentences = String(text ?? '').replace(/```[\s\S]*?(?:```|$)/g, '\nĐoạn mã ở khung chat.\n').split('\n')
    .map((line) => line.replace(/^\s*[-•–*+]\s+/, '').replace(/^\s*(\d+)[.)]\s+/, '$1, ').replace(/\*\*|[`#]/g, '').trim())
    .filter((line) => /\p{L}/u.test(line))
    .flatMap((line) => withEnd(line).split(/(?<=[.!?])\s+/));
  const out = [];
  let total = 0;
  for (const sentence of sentences) {
    if (total && total + sentence.length > most) { out.push('Phần còn lại ở khung chat.'); break; }
    total += sentence.length;
    for (const part of out.length ? cutLong(sentence) : cutFirst(sentence)) {
      if (out.length > 1 && out.at(-1).length + part.length < 110) out[out.length - 1] += ` ${part}`;
      else out.push(part);
    }
  }
  return out.map((shown) => ({ shown, said: forEars(shown) })).filter(({ said }) => /\p{L}/u.test(said));
}

/** Somebody needs a yes, a no or a choice. Saying yes stays a matter of pressing the button: a misheard word must not run a command. */
export function askInWords(name, ask, here) {
  if (ask.plan) return `${name} lên xong kế hoạch rồi. Bạn đọc ở khung chat rồi bấm Duyệt kế hoạch hoặc Chưa được.`;
  if (!ask.questions) return `${name} xin phép: ${ask.title}. Bạn bấm Cho phép hoặc Không cho phép ở khung chat.`;
  const asked = ask.questions.map(({ question, options = [] }) => [question, ...options.map((o, i) => `${i + 1}, ${o.label}.`)].join('\n')).join('\n');
  return `${name} hỏi bạn:\n${asked}\n${here && ask.questions.length === 1 ? 'Bạn nói câu trả lời, hoặc chọn ở khung chat.' : 'Bạn chọn câu trả lời ở khung chat nhé.'}`;
}

/** Sounds people make while thinking are not orders. */
export const isFiller = (text) => !text.toLowerCase().replace(/(?<!\p{L})(?:ừ+|ừm|ờ+|à+|ơ+|ậm|hừm|um|uh|ah|ha)(?!\p{L})/gu, '').match(/\p{L}/u);
