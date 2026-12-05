import type { PropsOf } from '@site-studio/shared';
import { InlineText } from '../../../components/RichText';
import { Photo } from './parts';

export function HeroSection({ props }: { props: PropsOf<'hero'> }) {
  return (
    <header className="s-hero">
      <div className="s-hero__text">
        <h1>
          <InlineText text={props.headline || ' '} />
        </h1>
        {props.tagline && (
          <p className="s-hero__tagline">
            <InlineText text={props.tagline} />
          </p>
        )}
      </div>
      <Photo caption={props.photoCaption} large />
    </header>
  );
}
