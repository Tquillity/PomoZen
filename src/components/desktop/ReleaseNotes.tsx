import type { ReactNode } from 'react';

import { parseMarkdownLite } from '../../utils/markdownLite';
import type { MdBlock, MdInline } from '../../utils/markdownLite';

const renderInline = (nodes: MdInline[]): ReactNode[] =>
  nodes.map((node, index) => {
    switch (node.type) {
      case 'bold':
        return <strong key={index}>{renderInline(node.children)}</strong>;
      case 'code':
        return (
          <code key={index} className="rounded bg-black/20 px-1 font-mono text-[0.9em]">
            {node.text}
          </code>
        );
      case 'link':
        // External links are opened in the system browser by desktop.service.
        return (
          <a key={index} href={node.href} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
            {renderInline(node.children)}
          </a>
        );
      default:
        return node.text;
    }
  });

const HEADING_CLASS = 'mt-2 font-semibold text-white first:mt-0';

const renderBlock = (block: MdBlock, index: number) => {
  if (block.type === 'heading') {
    // Notes sit inside the banner/toast: start at h3 to keep the outline sane.
    const children = renderInline(block.children);
    if (block.level <= 2) return <h3 key={index} className={`${HEADING_CLASS} text-sm`}>{children}</h3>;
    return <h4 key={index} className={`${HEADING_CLASS} text-xs uppercase tracking-wide text-white/80`}>{children}</h4>;
  }
  if (block.type === 'list') {
    return (
      <ul key={index} className="ml-4 list-disc space-y-0.5">
        {block.items.map((item, itemIndex) => (
          <li key={itemIndex}>{renderInline(item)}</li>
        ))}
      </ul>
    );
  }
  return <p key={index}>{renderInline(block.children)}</p>;
};

interface ReleaseNotesProps {
  notes: string;
  id?: string;
}

/** Release notes (safe Markdown subset), scrollable with a max height. */
export const ReleaseNotes = ({ notes, id }: ReleaseNotesProps) => (
  <div
    id={id}
    tabIndex={0}
    aria-label="Release notes"
    className="mt-2 max-h-60 space-y-1.5 overflow-y-auto rounded-lg bg-black/20 p-3 text-left text-xs leading-relaxed text-white/90 focus-visible:outline focus-visible:outline-2"
  >
    {parseMarkdownLite(notes).map(renderBlock)}
  </div>
);
