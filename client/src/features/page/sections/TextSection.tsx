import type { PropsOf } from '@site-studio/shared';
import { RichText } from '../../../components/RichText';
import { Heading } from './parts';

export function TextSection({ props }: { props: PropsOf<'text'> }) {
  return (
    <section className="s-text">
      <Heading text={props.heading} />
      <RichText text={props.body} />
    </section>
  );
}
