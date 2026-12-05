import type { PropsOf } from '@site-studio/shared';
import { InlineText, RichText } from '../../../components/RichText';
import { Heading } from './parts';

export function MenuSection({ props }: { props: PropsOf<'menu'> }) {
  return (
    <section className="s-menu">
      <Heading text={props.heading} />
      {props.intro && <RichText className="s-menu__intro" text={props.intro} />}
      <ul>
        {props.items.map((item, i) => (
          <li key={i}>
            <div className="s-menu__row">
              <span className="s-menu__name">
                <InlineText text={item.name || 'Untitled item'} />
              </span>
              <span className="s-menu__dots" aria-hidden />
              <span className="s-menu__price">
                <InlineText text={item.price} />
              </span>
            </div>
            {item.description && (
              <div className="s-menu__desc">
                <InlineText text={item.description} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
