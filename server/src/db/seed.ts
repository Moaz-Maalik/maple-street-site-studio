import { SAMPLE_BUSINESS_NAME, SAMPLE_PAGE_ID, samplePage } from '@site-studio/shared';
import type { PageService } from '../services/page.service';

/** Creates the sample bakery page on first run. Does nothing if it already exists. */
export function seedSamplePage(pageService: PageService): void {
  pageService.createIfMissing(SAMPLE_PAGE_ID, SAMPLE_BUSINESS_NAME, samplePage());
}
