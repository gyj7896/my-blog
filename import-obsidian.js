// 옵시디언 볼트의 '40 블로그' 폴더에서 완성된 글(draft 꺼짐, published 안 됨)을 블로그로 가져옵니다.
// 가져온 뒤에는 옵시디언 노트의 published를 true로 바꿔 다시 올라가지 않게 합니다.
//
// 사용: node import-obsidian.js            (npm run import)
//       node import-obsidian.js --dry-run  (무엇을 가져올지 보기만 함)
// 볼트 위치를 바꾸려면 환경 변수 OBSIDIAN_VAULT를 지정하세요.
import { readFile, writeFile, readdir, copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { parseFrontMatter } from './js/markdown.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const VAULT = process.env.OBSIDIAN_VAULT || join(homedir(), 'OneDrive', '문서', 'Obsidian Vault');
const SOURCE_DIR = join(VAULT, '40 블로그');
const ATTACH_DIR = join(VAULT, '99 첨부');
const POSTS_DIR = join(ROOT, 'posts');
const IMAGES_DIR = join(ROOT, 'images');
const INDEX_FILE = join(POSTS_DIR, 'index.json');
const DRY_RUN = process.argv.includes('--dry-run');
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);

const isTrue = (value) => String(value).trim().toLowerCase() === 'true';

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function slugify(text) {
  return (
    String(text)
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'post'
  );
}

// 블로그 front matter 한 줄에 안전하게 넣을 수 있게 정리
const clean = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

/* ---------- 옵시디언 문법 → 블로그 마크다운 ---------- */

function convertObsidian(body, noteDir) {
  const images = [];
  // 코드 블록(홀수 번째 조각)은 그대로 두고 나머지만 변환
  const parts = body.split(/(^```[\s\S]*?^```[ \t]*$)/m);
  const converted = parts.map((part, idx) => {
    if (idx % 2 === 1) return part;
    return part
      .replace(/%%[\s\S]*?%%/g, '') // 옵시디언 주석
      .replace(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (match, target, alias) => {
        const name = target.trim();
        if (!IMAGE_EXT.has(extname(name).toLowerCase())) return name; // 노트 임베드는 이름만
        const source = findAttachment(name, noteDir);
        if (!source) {
          console.warn(`  ! 이미지를 찾지 못했어요: ${name}`);
          return `(이미지 없음: ${name})`;
        }
        images.push(source);
        const alt = alias && !/^\d+(x\d+)?$/.test(alias.trim()) ? alias.trim() : basename(name, extname(name));
        return `![${alt}](images/${encodeURI(basename(name))})`;
      })
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => (alias || target.split('#')[0]).trim())
      .replace(/==(?=\S)([^=\n]*?\S)==/g, '**$1**') // 하이라이트 → 굵게
      .replace(/^(\s*>\s*)\[!([\w-]+)\][+-]?[ \t]*(.*)$/gm, (_, prefix, type, title) => `${prefix}**${title || type}**`);
  });
  return { text: converted.join('').replace(/\n{3,}/g, '\n\n').trim() + '\n', images };
}

function findAttachment(name, noteDir) {
  const candidates = [join(noteDir, name), join(ATTACH_DIR, name), join(VAULT, name)];
  return candidates.find((p) => existsSync(p)) || null;
}

/* ---------- 옵시디언 노트에 published: true 표시 ---------- */

function markPublished(raw) {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const match = raw.match(/^(﻿?---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!match) return null;
  let fm = match[2];
  if (/^published\s*:.*$/m.test(fm)) fm = fm.replace(/^published\s*:.*$/m, 'published: true');
  else fm = `${fm}${eol}published: true`;
  return match[1] + fm + match[3] + raw.slice(match[0].length);
}

/* ---------- 실행 ---------- */

async function main() {
  if (!existsSync(SOURCE_DIR)) {
    console.error(`블로그 폴더가 없어요: ${SOURCE_DIR}`);
    process.exitCode = 1;
    return;
  }

  const index = JSON.parse(await readFile(INDEX_FILE, 'utf8'));
  const names = (await readdir(SOURCE_DIR)).filter((f) => f.toLowerCase().endsWith('.md')).sort();
  const imported = [];

  for (const name of names) {
    const notePath = join(SOURCE_DIR, name);
    const raw = await readFile(notePath, 'utf8');
    const { meta, body } = parseFrontMatter(raw);

    if (!/^﻿?---\r?\n/.test(raw)) {
      console.log(`- 건너뜀 (속성 없음): ${name}`);
      continue;
    }
    if (isTrue(meta.published)) continue; // 이미 올린 글
    if (isTrue(meta.draft)) {
      console.log(`- 건너뜀 (draft): ${name}`);
      continue;
    }

    const title = clean(meta.title) || basename(name, '.md');
    const dateSource = [meta.date, meta['생성일']].map(clean).find((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const date = dateSource || today();
    const fileName = `${date}-${slugify(clean(meta.slug) || title)}.md`;

    if (index.includes(fileName) || existsSync(join(POSTS_DIR, fileName))) {
      console.warn(`! 같은 이름의 글이 이미 있어 건너뜀: ${name} → ${fileName} (slug를 바꿔 주세요)`);
      continue;
    }

    const rawTags = Array.isArray(meta.tags) ? meta.tags : meta.tags ? [meta.tags] : [];
    const tags = rawTags.map((t) => clean(t).replace(/^#/, '').replace(/[,[\]]/g, '')).filter((t) => t && !t.includes('/'));
    const { text, images } = convertObsidian(body, SOURCE_DIR);

    const post = [
      '---',
      `title: ${title}`,
      `date: ${date}`,
      `description: ${clean(meta.description)}`,
      `tags: [${tags.join(', ')}]`,
      '---',
      '',
      text,
    ].join('\n');

    imported.push({ name, notePath, raw, fileName, post, images, title });
  }

  if (!imported.length) {
    console.log('가져올 글이 없어요. (draft가 꺼져 있고 published가 아닌 글만 가져와요)');
    return;
  }

  for (const item of imported) console.log(`+ ${item.name} → posts/${item.fileName}`);
  if (DRY_RUN) {
    console.log(`\n--dry-run: ${imported.length}개를 가져올 예정이에요. 아무것도 바꾸지 않았어요.`);
    return;
  }

  // 1) 블로그에 글과 이미지 쓰기
  for (const item of imported) {
    if (item.images.length) await mkdir(IMAGES_DIR, { recursive: true });
    for (const src of item.images) await copyFile(src, join(IMAGES_DIR, basename(src)));
    await writeFile(join(POSTS_DIR, item.fileName), item.post, 'utf8');
    index.push(item.fileName);
  }
  await writeFile(INDEX_FILE, `${JSON.stringify(index, null, 2)}\n`, 'utf8');

  // 2) 옵시디언 노트에 published 표시
  for (const item of imported) {
    const updated = markPublished(item.raw);
    if (updated) await writeFile(item.notePath, updated, 'utf8');
    else console.warn(`! published 표시를 못 했어요: ${item.name}`);
  }

  console.log(`\n${imported.length}개 글을 블로그에 올리고, 옵시디언 노트에 published를 체크했어요.`);
}

main().catch((err) => {
  console.error('가져오기 실패:', err.message);
  process.exitCode = 1;
});
