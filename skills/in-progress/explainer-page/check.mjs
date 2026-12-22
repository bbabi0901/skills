#!/usr/bin/env node
// Checks a flow page's DATA block against the rules a machine can judge. shoot.sh and shoot.ps1 run it first
// and stop if it fails. Usage: node check.mjs page.html
//
// What it checks, per bookmark:
// - at most 12 boxes, at most 4 lines per box, every box title starts with a picture character (its kind)
// - every line has from/to that name real boxes, and its path uses only M, H, V
// - bookmark name and step name `k` are one word; `k` is 5 characters or fewer; overview has no `t`/`w`
// - every id in `on` and `seq` exists; a step has at most 5 `seq` rows; a line appears once per step in `seq`
// - a `seq` line has a label and `lx`/`ly`, and is listed in that step's `on`
// - a labelled line that lights up in a step with `seq` has a `seq` row (no lit line without an explanation)
// - every word of a line's label in a step also appears in that row's sentence (label and sentence say the same thing)
// - the file makes no outside request (the only URL is the SVG namespace)
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: node check.mjs page.html'); process.exit(2); }
const html = readFileSync(file, 'utf8');
const m = html.match(/\/\/ ===== DATA 시작[^\n]*\n([\s\S]*?)\/\/ ===== DATA 끝/);
if (!m) { console.error('DATA 블록을 찾지 못했다'); process.exit(2); }
const DATA = new Function(`${m[1]}; return DATA;`)();
const books = Array.isArray(DATA) ? DATA : [DATA];
const errs = [];

// 낱말의 줄기: 한글 낱말은 끝 글자(어미, 조사)를 떼고, 두 글자 이상 남으면 마지막 받침도 뗀다.
// `말하기`와 `말함`, `만들기`와 `만듦`, `보기`와 `봄`을 같은 말로 본다.
const hangul = c => c >= '가' && c <= '힣';
const stem = w => {
  const cs = [...w];
  if (!cs.some(hangul)) return w;
  const s = cs.length > 1 && hangul(cs.at(-1)) ? cs.slice(0, -1) : cs;
  const last = s.at(-1);
  if (s.length > 1 && hangul(last)) s[s.length - 1] = String.fromCharCode(last.charCodeAt(0) - (last.charCodeAt(0) - 0xac00) % 28);
  return s.join('').normalize('NFD');
};

for (const [n, d] of books.entries()) {
  const err = (where, msg) => errs.push(`[${d.tab ?? d.name ?? n + 1}] ${where}: ${msg}`);
  const box = new Map(d.boxes.map(b => [b.id, b])), line = new Map(d.lines.map(l => [l.id, l]));

  if (books.length > 1 && (!d.tab || /\s/.test(d.tab))) err('책갈피', `이름 "${d.tab}"은 낱말 하나여야 한다`);
  if (d.boxes.length > 12) err('상자', `${d.boxes.length}개다. 12개 이하여야 한다`);
  for (const b of d.boxes) {
    if (!/^\p{Extended_Pictographic}/u.test(b.title)) err(`상자 ${b.id}`, `제목 "${b.title}" 앞에 종류를 나타내는 그림 글자가 없다`);
    if (b.lines.length > 4) err(`상자 ${b.id}`, `${b.lines.length}줄이다. 4줄 이하여야 한다`);
  }
  for (const l of d.lines) {
    for (const end of ['from', 'to']) if (!box.has(l[end])) err(`선 ${l.id}`, `${end} "${l[end]}"이 상자 id가 아니다`);
    if (/[^MHV\d\s.,-]/.test(l.d)) err(`선 ${l.id}`, `길 "${l.d}"이 가로(H)와 세로(V)만 쓰지 않는다`);
  }
  if (d.overview && ('t' in d.overview || 'w' in d.overview)) err('전체 보기', '`t`와 `w`는 쓰지 않는다');

  for (const [i, st] of d.steps.entries()) {
    const at = `${i + 1}단계 ${st.k}`;
    if (/\s/.test(st.k) || [...st.k].length > 5) err(at, `단계 이름 "${st.k}"은 한 낱말, 5자 이하여야 한다`);
    for (const id of st.on) if (!box.has(id) && !line.has(id)) err(at, `on의 "${id}"이 상자나 선의 id가 아니다`);
    if (!st.seq) continue;
    if (st.seq.length > 5) err(at, `번호 줄이 ${st.seq.length}개다. 5개 이하여야 한다`);
    const seen = new Set();
    for (const [id, text, own] of st.seq) {
      if (!box.has(id) && !line.has(id)) { err(at, `seq의 "${id}"이 상자나 선의 id가 아니다`); continue; }
      if (seen.has(id)) err(at, `"${id}"을 seq에 두 번 썼다`);
      seen.add(id);
      if (!st.on.includes(id)) err(at, `seq의 "${id}"이 on에 없다`);
      const l = line.get(id);
      if (!l) continue;
      const label = own ?? l.label;
      if (!label) { err(at, `선 ${id}에 이름표가 없다`); continue; }
      if (l.lx == null || l.ly == null) err(at, `선 ${id}에 lx, ly가 없어 번호를 붙일 자리가 없다`);
      const sentence = text.normalize('NFD');
      const missing = label.split(/\s+/).filter(w => !sentence.includes(stem(w)));
      if (missing.length) err(at, `선 ${id}의 이름표 "${label}"과 설명 "${text}"이 다른 말을 한다 (설명에 없는 말: ${missing.join(', ')})`);
    }
    for (const id of st.on) if (line.get(id)?.label && !seen.has(id)) err(at, `선 ${id}("${line.get(id).label}")가 켜지는데 seq에 설명 줄이 없다`);
  }
}

const urls = (html.match(/https?:\/\/[^\s"'<>)]+/g) ?? []).filter(u => u !== 'http://www.w3.org/2000/svg');
if (urls.length) errs.push(`외부 주소가 있다: ${[...new Set(urls)].join(', ')}`);

if (errs.length) { console.error(errs.join('\n') + `\n\n규칙을 어긴 곳이 ${errs.length}개다. 고친 뒤 다시 돌린다.`); process.exit(1); }
console.log(`check.mjs: 어긴 곳 없음 (책갈피 ${books.length}개)`);
