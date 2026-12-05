/** Plain text from the page: paragraphs, line breaks, and [placeholders] highlighted for the owner to fill in. */
import { Fragment } from 'react';

export function RichText({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className={className}>
      {paragraphs.map((p, i) => (
        <p key={i}>
          <InlineText text={p} />
        </p>
      ))}
    </div>
  );
}

export function InlineText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {li > 0 && <br />}
          {line.split(/(\[[^\]\n]{1,80}\])/).map((part, i) =>
            /^\[[^\]]+\]$/.test(part) ? (
              <mark key={i} className="todo" title="Placeholder: fill this in">
                {part}
              </mark>
            ) : (
              <Fragment key={i}>{part}</Fragment>
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}
