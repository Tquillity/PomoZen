import { describe, it, expect } from 'vitest';

import { parseInline, parseMarkdownLite } from '../utils/markdownLite';

describe('markdownLite', () => {
  it('parses headings, lists and paragraphs', () => {
    const blocks = parseMarkdownLite('## 1.5.0\n\n### Added\n- **Tray** check\n- Notes\n  continued\n\nPlain text\nsecond line');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'heading', 'list', 'paragraph']);
    expect(blocks[0]).toEqual({ type: 'heading', level: 2, children: [{ type: 'text', text: '1.5.0' }] });
    const list = blocks[2];
    expect(list.type === 'list' && list.items).toEqual([
      [{ type: 'bold', children: [{ type: 'text', text: 'Tray' }] }, { type: 'text', text: ' check' }],
      [{ type: 'text', text: 'Notes continued' }],
    ]);
    expect(blocks[3]).toEqual({ type: 'paragraph', children: [{ type: 'text', text: 'Plain text second line' }] });
  });

  it('keeps only http(s) links and never produces HTML', () => {
    expect(parseInline('[site](https://pomozen.online) and [x](javascript:void0)')).toEqual([
      { type: 'link', href: 'https://pomozen.online/', children: [{ type: 'text', text: 'site' }] },
      { type: 'text', text: ' and x' },
    ]);
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([
      { type: 'text', text: '<img src=x onerror=alert(1)>' },
    ]);
  });

  it('parses inline code', () => {
    expect(parseInline('run `pomozen --toggle`')).toEqual([
      { type: 'text', text: 'run ' },
      { type: 'code', text: 'pomozen --toggle' },
    ]);
  });
});
