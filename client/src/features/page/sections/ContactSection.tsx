import type { PropsOf } from '@site-studio/shared';
import { InlineText } from '../../../components/RichText';
import { Heading } from './parts';

export function ContactSection({ props }: { props: PropsOf<'contact'> }) {
  const rows: [label: string, value: string][] = [
    ['Phone', props.phone],
    ['Email', props.email],
    ['Address', props.address],
    ['Instagram', props.instagram],
  ];
  return (
    <section className="s-contact">
      <Heading text={props.heading} />
      <dl>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="s-contact__row">
              <dt>{label}</dt>
              <dd>
                <InlineText text={value} />
              </dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
