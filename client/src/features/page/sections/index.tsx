/**
 * How each section type looks on the site: one component per type.
 * The `views` map is typed over every section type in the catalog, so adding a
 * type in shared/src/sections.ts fails the build until it has a view here.
 */
import type { JSX } from 'react';
import type { PropsOf, Section, SectionType } from '@site-studio/shared';
import { BannerSection } from './BannerSection';
import { ContactSection } from './ContactSection';
import { GallerySection } from './GallerySection';
import { HeroSection } from './HeroSection';
import { HoursSection } from './HoursSection';
import { MenuSection } from './MenuSection';
import { TextSection } from './TextSection';

type Views = { [K in SectionType]: (props: { props: PropsOf<K> }) => JSX.Element };

const views: Views = {
  hero: HeroSection,
  text: TextSection,
  menu: MenuSection,
  gallery: GallerySection,
  hours: HoursSection,
  contact: ContactSection,
  banner: BannerSection,
};

export function SectionView({ section }: { section: Section }) {
  const View = views[section.type] as (p: { props: unknown }) => JSX.Element;
  return <View props={section.props} />;
}
