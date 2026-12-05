import { InlineText } from '../../../components/RichText';
import { cn } from '../../../utils/cn';

export function Heading({ text }: { text: string }) {
  return text ? (
    <h2>
      <InlineText text={text} />
    </h2>
  ) : null;
}

/** Photos are captioned placeholders (no uploads in this version). */
export function Photo({ caption, large }: { caption: string; large?: boolean }) {
  return (
    <figure className={cn('photo', large && 'photo--large')}>
      <div className="photo__frame" aria-hidden>
        <span className="photo__icon">📷</span>
      </div>
      {caption && (
        <figcaption>
          <InlineText text={caption} />
        </figcaption>
      )}
    </figure>
  );
}
