/**
 * @fileoverview A tiny, safe Markdown subset for release notes: headings,
 * bullet lists, paragraphs, **bold**, `code` and [links](https://...).
 * It produces a plain data tree (never HTML), which a component renders as
 * React elements. Anything else is shown as text.
 *
 * @module markdownLite
 */

export type MdInline =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: MdInline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; children: MdInline[] };

export type MdBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: MdInline[] }
  | { type: 'list'; items: MdInline[][] }
  | { type: 'paragraph'; children: MdInline[] };

const INLINE_TOKEN = /\*\*(.+?)\*\*|__(.+?)__|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`/g;

/** Only absolute http(s) links are kept; anything else stays text. */
export const safeHref = (href: string): string | null => {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

export const parseInline = (source: string): MdInline[] => {
  const out: MdInline[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last?.type === 'text') last.text += text;
    else out.push({ type: 'text', text });
  };

  let cursor = 0;
  for (const match of source.matchAll(INLINE_TOKEN)) {
    const index = match.index ?? 0;
    pushText(source.slice(cursor, index));
    const [whole, bold, boldAlt, linkText, linkHref, code] = match;
    if (bold !== undefined || boldAlt !== undefined) {
      out.push({ type: 'bold', children: parseInline(bold ?? boldAlt ?? '') });
    } else if (linkText !== undefined && linkHref !== undefined) {
      const href = safeHref(linkHref);
      if (href) out.push({ type: 'link', href, children: parseInline(linkText) });
      else pushText(linkText);
    } else if (code !== undefined) {
      out.push({ type: 'code', text: code });
    } else {
      pushText(whole);
    }
    cursor = index + whole.length;
  }
  pushText(source.slice(cursor));
  return out;
};

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;

export const parseMarkdownLite = (source: string): MdBlock[] => {
  const blocks: MdBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list && list.length > 0) {
      blocks.push({ type: 'list', items: list.map(parseInline) });
    }
    list = null;
  };

  for (const rawLine of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim() === '') {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(4, heading[1].length) as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, children: parseInline(heading[2]) });
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      flushParagraph();
      if (!list) list = [];
      list.push(bullet[1]);
      continue;
    }
    if (list && /^\s+\S/.test(rawLine)) {
      // Continuation of the previous bullet.
      list[list.length - 1] += ` ${line.trim()}`;
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks;
};
