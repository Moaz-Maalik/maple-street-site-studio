import type { PropsOf } from '@site-studio/shared';
import { InlineText } from '../../../components/RichText';

export function BannerSection({ props }: { props: PropsOf<'banner'> }) {
  return (
    <aside className={`s-banner s-banner--${props.style}`}>
      <InlineText text={props.message || ' '} />
    </aside>
  );
}
