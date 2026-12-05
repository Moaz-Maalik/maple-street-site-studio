import type { PropsOf } from '@site-studio/shared';
import { Heading, Photo } from './parts';

export function GallerySection({ props }: { props: PropsOf<'gallery'> }) {
  return (
    <section className="s-gallery">
      <Heading text={props.heading} />
      <div className="s-gallery__grid">
        {props.photos.map((photo, i) => (
          <Photo key={i} caption={photo.caption} />
        ))}
      </div>
    </section>
  );
}
