import { SAMPLE_PAGE_ID } from '@site-studio/shared';

/** This demo edits one page. With routing, the id would come from the URL. */
export const PAGE_ID = SAMPLE_PAGE_ID;

export const queryKeys = {
  page: ['page', PAGE_ID],
  messages: ['messages', PAGE_ID],
  revisions: ['revisions', PAGE_ID],
};
