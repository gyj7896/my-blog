// 마크다운 → HTML 변환기 (외부 라이브러리 없이 직접 구현)
// parseMarkdown(text)는 DOM에 의존하지 않는 순수 함수입니다.
// 원문은 모두 이스케이프한 뒤 변환하므로, 결과를 innerHTML에 넣어도 안전합니다.

const FENCE_RE = /^\s{0,3}```\s*([\w+#.-]*)\s*$/;
const FENCE_END_RE = /^\s{0,3}```\s*$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const HR_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_RE = /^\s{0,3}>\s?/;
const LIST_RE = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const TABLE_DIVIDER_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
// 링크/이미지의 (주소 "제목") 부분. 주소 안의 괄호 한 겹까지 허용합니다. 예: wiki/Foo_(bar)
const URL_PART = String.raw`\(\s*((?:[^()\s]|\([^()\s]*\))+)(?:\s+"([^"]*)")?\s*\)`;

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

/** 마크다운 문자열을 HTML 문자열로 변환합니다. */
export function parseMarkdown(text) {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .split('\n');
  return parseBlocks(lines, { usedIds: new Set() });
}

/** 글 맨 위의 front matter(--- ... ---)를 분리합니다. key: value, [a, b] 배열, "- 항목" 목록만 지원합니다. */
export function parseFrontMatter(raw) {
  const text = String(raw ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return { meta: {}, body: text };

  const meta = {};
  let lastKey = null;
  for (const line of match[1].split('\n')) {
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && lastKey) {
      if (!Array.isArray(meta[lastKey])) meta[lastKey] = [];
      meta[lastKey].push(unquote(item[1]));
      continue;
    }
    const pair = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!pair) continue;
    const [, key, rawValue] = pair;
    const value = rawValue.trim();
    lastKey = key;
    if (/^\[.*\]$/.test(value)) {
      meta[key] = value.slice(1, -1).split(',').map(unquote).filter(Boolean);
    } else {
      meta[key] = unquote(value);
    }
  }
  return { meta, body: text.slice(match[0].length) };
}

function unquote(value) {
  return value.trim().replace(/^(['"])(.*)\1$/, '$2');
}

/* ---------- 블록 ---------- */

function parseBlocks(lines, ctx) {
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    let m;

    if (!line.trim()) {
      i++;
      continue;
    }

    // 코드 블록
    if ((m = line.match(FENCE_RE))) {
      const code = [];
      i++;
      while (i < lines.length && !FENCE_END_RE.test(lines[i])) code.push(lines[i++]);
      i++; // 닫는 ``` 건너뛰기
      const cls = m[1] ? ` class="language-${escapeHtml(m[1])}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    // 제목
    if ((m = line.match(HEADING_RE))) {
      const level = m[1].length;
      const id = slugify(m[2], ctx.usedIds);
      out.push(`<h${level} id="${escapeHtml(id)}">${inline(m[2])}</h${level}>`);
      i++;
      continue;
    }

    // 수평선 (목록보다 먼저 검사: "- - -" 같은 경우)
    if (HR_RE.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // 인용
    if (QUOTE_RE.test(line)) {
      const quote = [];
      while (i < lines.length && lines[i].trim() && QUOTE_RE.test(lines[i])) {
        quote.push(lines[i++].replace(QUOTE_RE, ''));
      }
      out.push(`<blockquote>\n${parseBlocks(quote, ctx)}\n</blockquote>`);
      continue;
    }

    // 목록
    if (isListStart(line)) {
      const first = line.match(LIST_RE);
      const baseIndent = first[1].length;
      const ordered = /\d/.test(first[2]);
      // 같은 단계에서 목록 종류(글머리표 ↔ 번호)가 바뀌면 새 목록으로 나눕니다.
      const switchesType = (l) => {
        const m = l.match(LIST_RE);
        return Boolean(m) && m[1].length <= baseIndent + 1 && /\d/.test(m[2]) !== ordered;
      };
      const block = [lines[i++]];
      while (i < lines.length && !switchesType(lines[i])) {
        const current = lines[i];
        if (!current.trim()) {
          const next = lines[i + 1];
          if (next !== undefined && (LIST_RE.test(next) || /^\s+\S/.test(next))) {
            block.push(current);
            i++;
            continue;
          }
          break;
        }
        if (LIST_RE.test(current) || /^\s+\S/.test(current)) {
          block.push(current);
          i++;
          continue;
        }
        break;
      }
      out.push(renderList(block, ctx));
      continue;
    }

    // 표
    if (isTableStart(lines, i)) {
      const header = splitRow(line);
      const aligns = splitRow(lines[i + 1]).map(alignOf);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(splitRow(lines[i++]));
      out.push(renderTable(header, aligns, rows));
      continue;
    }

    // 문단
    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !interruptsParagraph(lines, i)) {
      para.push(lines[i++].trim());
    }
    out.push(`<p>${inline(para.join('\n'))}</p>`);
  }

  return out.join('\n');
}

function isListStart(line) {
  const m = line.match(LIST_RE);
  return Boolean(m) && m[1].length <= 3;
}

// 문단 도중에는 "1." 로 시작하는 번호 목록만 새 목록으로 봅니다. ("2026. 12. 2." 같은 문장 보호)
function interruptsParagraph(lines, i) {
  const line = lines[i];
  if (FENCE_RE.test(line) || HEADING_RE.test(line) || HR_RE.test(line) || QUOTE_RE.test(line)) return true;
  if (isTableStart(lines, i)) return true;
  const m = line.match(LIST_RE);
  if (m && m[1].length <= 3) return !/\d/.test(m[2]) || parseInt(m[2], 10) === 1;
  return false;
}

function renderList(block, ctx) {
  const first = block[0].match(LIST_RE);
  const baseIndent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items = [];

  for (const line of block) {
    const m = line.match(LIST_RE);
    if (m && m[1].length <= baseIndent + 1) {
      items.push({ text: [m[3]], sub: [] });
      continue;
    }
    const current = items[items.length - 1];
    // 하위 블록이 시작되기 전의 들여쓴 줄은 항목 본문에 이어 붙입니다.
    if (!current.sub.length && line.trim() && !LIST_RE.test(line)) current.text.push(line.trim());
    else current.sub.push(line);
  }

  const tag = ordered ? 'ol' : 'ul';
  const start = ordered ? parseInt(first[2], 10) : 1;
  const startAttr = ordered && start !== 1 ? ` start="${start}"` : '';
  const html = items.map(({ text, sub }) => {
    const nested = sub.some((l) => l.trim()) ? `\n${parseBlocks(dedent(sub), ctx)}\n` : '';
    return `<li>${inline(text.join('\n'))}${nested}</li>`;
  });
  return `<${tag}${startAttr}>\n${html.join('\n')}\n</${tag}>`;
}

function dedent(lines) {
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length);
  const min = Math.min(...indents);
  return lines.map((l) => l.slice(Math.min(min, l.match(/^\s*/)[0].length)));
}

function isTableStart(lines, i) {
  const next = lines[i + 1];
  return lines[i].includes('|') && next !== undefined && next.includes('|') && TABLE_DIVIDER_RE.test(next);
}

function splitRow(row) {
  let s = row.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function alignOf(cell) {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return '';
}

function renderTable(header, aligns, rows) {
  const cell = (tag, content, j) => {
    const style = aligns[j] ? ` style="text-align:${aligns[j]}"` : '';
    return `<${tag}${style}>${inline(content ?? '')}</${tag}>`;
  };
  const head = `<tr>${header.map((c, j) => cell('th', c, j)).join('')}</tr>`;
  const body = rows.map((r) => `<tr>${header.map((_, j) => cell('td', r[j], j)).join('')}</tr>`).join('\n');
  return `<div class="table-wrap"><table>\n<thead>${head}</thead>\n<tbody>\n${body}\n</tbody>\n</table></div>`;
}

function slugify(text, usedIds) {
  const base =
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
  let id = base;
  let n = 1;
  while (usedIds.has(id)) id = `${base}-${n++}`;
  usedIds.add(id);
  return id;
}

/* ---------- 인라인 ---------- */

// 링크·코드처럼 이미 HTML로 만든 조각은 자리표시자(\u0000번호\u0000)로 빼 두었다가 마지막에 되돌립니다.
function inline(source) {
  const tokens = [];
  const stash = (html) => `\u0000${tokens.push(html) - 1}\u0000`;

  let s = source.replace(/\u0000/g, '');

  // 인라인 코드
  s = s.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // 백슬래시 이스케이프 (\* → *)
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, (_, ch) => stash(escapeHtml(ch)));

  // 이미지
  s = s.replace(new RegExp(`!\\[([^\\]]*)\\]${URL_PART}`, 'g'), (_, alt, url, title) =>
    stash(
      `<img src="${escapeHtml(safeUrl(url))}" alt="${escapeHtml(alt)}"` +
        `${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy">`
    )
  );

  // 링크
  s = s.replace(new RegExp(`\\[([^\\]]+)\\]${URL_PART}`, 'g'), (_, label, url, title) =>
    stash(linkHtml(safeUrl(url), formatText(label), title))
  );

  // 자동 링크: <https://...> 또는 맨 URL
  s = s.replace(/<(https?:\/\/[^\s>]+)>/g, (_, url) => stash(linkHtml(url, escapeHtml(url))));
  s = s.replace(/https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,:;!?]/g, (url) => stash(linkHtml(url, escapeHtml(url))));

  s = formatText(s);

  while (/\u0000\d+\u0000/.test(s)) {
    s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => tokens[Number(n)]);
  }
  return s;
}

// 이스케이프 후 굵게/기울임/취소선/줄바꿈 처리
function formatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>')
    .replace(/(^|[^\p{L}\p{N}_])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
    .replace(/[ \t]*\\?\n/g, '<br>\n');
}

function linkHtml(href, labelHtml, title) {
  const external = /^https?:/i.test(href);
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
  const extAttr = external ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${escapeHtml(href)}"${titleAttr}${extAttr}>${labelHtml}</a>`;
}

// http(s), mailto, 상대 경로, #앵커만 허용합니다. javascript: 같은 스킴은 막습니다.
function safeUrl(url) {
  const trimmed = url.trim();
  const compact = trimmed.replace(/[\u0000- \u007f]/g, '');
  if (/^[a-z][a-z0-9+.-]*:/i.test(compact) && !/^(https?|mailto):/i.test(compact)) return '#';
  return trimmed;
}
