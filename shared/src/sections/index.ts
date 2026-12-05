/**
 * The section catalog: the single source of truth for what a page can contain.
 *
 * Everything the owner can do by hand, and everything the assistant can do, is
 * bounded by these definitions. To add a section type: add a file in this folder,
 * list it below, and add its view in client/src/features/page/sections/
 * (TypeScript fails the build until you do). The edit form, the "add section"
 * picker, validation and the assistant's tools all pick it up from here.
 */
import type { z } from 'zod';
import { bannerSection } from './banner';
import { contactSection } from './contact';
import type { SectionDefinition } from './define';
import { gallerySection } from './gallery';
import { heroSection } from './hero';
import { hoursSection } from './hours';
import { menuSection } from './menu';
import { textSection } from './text';

export type { FieldSpec, SectionDefinition } from './define';
export { DAYS, DAY_LABELS, type Day } from './hours';

/** Every section type. The key is the type name stored in the page. */
export const sectionDefinitions = {
  hero: heroSection,
  text: textSection,
  menu: menuSection,
  gallery: gallerySection,
  hours: hoursSection,
  contact: contactSection,
  banner: bannerSection,
};

export type SectionDefinitions = typeof sectionDefinitions;
export type SectionType = keyof SectionDefinitions;
export const SECTION_TYPES = Object.keys(sectionDefinitions) as [SectionType, ...SectionType[]];

export type PropsOf<T extends SectionType> = z.infer<SectionDefinitions[T]['schema']>;

/** A section on the page. Discriminated on `type`, so `props` narrows per type. */
export type Section<T extends SectionType = SectionType> = T extends SectionType
  ? { id: string; type: T; props: PropsOf<T> }
  : never;

export function isSectionType(value: string): value is SectionType {
  return Object.hasOwn(sectionDefinitions, value);
}

/** Type-erased access for generic code (validation, forms, diffs). */
export function getDefinition(type: SectionType): SectionDefinition {
  return sectionDefinitions[type] as unknown as SectionDefinition;
}

export function sectionTitle(section: Section): string {
  const def = getDefinition(section.type);
  const specific = def.title?.(section.props)?.trim();
  return specific ? specific : def.label;
}
