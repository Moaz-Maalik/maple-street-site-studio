/**
 * How each section type looks on the live site. The mapped type below makes
 * the build fail if a section type is added to the catalog without a view.
 */
import { Fragment, type JSX } from 'react';
import { DAYS, DAY_LABELS, type PropsOf, type Section, type SectionType } from '@site-studio/shared';
import { formatTime } from '../lib/format';

/** Plain text with paragraphs, line breaks, and [placeholders] highlighted. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className={className}>
      {paragraphs.map((p, i) => (
        <p key={i}>
          <Inline text={p} />
        </p>
      ))}
    </div>
  );
}

export function Inline({ text }: { text: string }) {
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

function Photo({ caption, large }: { caption: string; large?: boolean }) {
  return (
    <figure className={`photo ${large ? 'photo--large' : ''}`}>
      <div className="photo__frame" aria-hidden>
        <span className="photo__icon">📷</span>
      </div>
      {caption && (
        <figcaption>
          <Inline text={caption} />
        </figcaption>
      )}
    </figure>
  );
}

const Heading = ({ text }: { text: string }) => (text ? <h2>{<Inline text={text} />}</h2> : null);

type Views = { [K in SectionType]: (props: { props: PropsOf<K> }) => JSX.Element };

const views: Views = {
  hero: ({ props }) => (
    <header className="s-hero">
      <div className="s-hero__text">
        <h1>
          <Inline text={props.headline || ' '} />
        </h1>
        {props.tagline && (
          <p className="s-hero__tagline">
            <Inline text={props.tagline} />
          </p>
        )}
      </div>
      <Photo caption={props.photoCaption} large />
    </header>
  ),

  text: ({ props }) => (
    <section className="s-text">
      <Heading text={props.heading} />
      <RichText text={props.body} />
    </section>
  ),

  menu: ({ props }) => (
    <section className="s-menu">
      <Heading text={props.heading} />
      {props.intro && <RichText className="s-menu__intro" text={props.intro} />}
      <ul>
        {props.items.map((item, i) => (
          <li key={i}>
            <div className="s-menu__row">
              <span className="s-menu__name">
                <Inline text={item.name || 'Untitled item'} />
              </span>
              <span className="s-menu__dots" aria-hidden />
              <span className="s-menu__price">
                <Inline text={item.price} />
              </span>
            </div>
            {item.description && (
              <div className="s-menu__desc">
                <Inline text={item.description} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  ),

  gallery: ({ props }) => (
    <section className="s-gallery">
      <Heading text={props.heading} />
      <div className="s-gallery__grid">
        {props.photos.map((photo, i) => (
          <Photo key={i} caption={photo.caption} />
        ))}
      </div>
    </section>
  ),

  hours: ({ props }) => (
    <section className="s-hours">
      <Heading text={props.heading} />
      <table>
        <tbody>
          {DAYS.map((day) => {
            const d = props.days[day];
            return (
              <tr key={day} className={d.closed ? 'is-closed' : ''}>
                <th scope="row">{DAY_LABELS[day]}</th>
                <td>{d.closed ? 'Closed' : `${formatTime(d.open)} – ${formatTime(d.close)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {props.note && (
        <p className="s-hours__note">
          <Inline text={props.note} />
        </p>
      )}
    </section>
  ),

  contact: ({ props }) => (
    <section className="s-contact">
      <Heading text={props.heading} />
      <dl>
        {props.phone && (
          <>
            <dt>Phone</dt>
            <dd>
              <Inline text={props.phone} />
            </dd>
          </>
        )}
        {props.email && (
          <>
            <dt>Email</dt>
            <dd>{props.email}</dd>
          </>
        )}
        {props.address && (
          <>
            <dt>Address</dt>
            <dd>
              <Inline text={props.address} />
            </dd>
          </>
        )}
        {props.instagram && (
          <>
            <dt>Instagram</dt>
            <dd>
              <Inline text={props.instagram} />
            </dd>
          </>
        )}
      </dl>
    </section>
  ),

  banner: ({ props }) => (
    <aside className={`s-banner s-banner--${props.style}`}>
      <Inline text={props.message || ' '} />
    </aside>
  ),
};

export function SectionView({ section }: { section: Section }) {
  const View = views[section.type] as (p: { props: unknown }) => JSX.Element;
  return <View props={section.props} />;
}
