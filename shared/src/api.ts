/** Wire types shared by the server and the React client. */
import type { PageDoc } from './page';

export type ChangeKind = 'added' | 'removed' | 'updated' | 'moved';

export interface ChangeDetail {
  label: string;
  before?: string;
  after?: string;
}

/** One line of "what changed", computed on the server by diffing two versions. */
export interface ChangeItem {
  sectionId: string;
  kind: ChangeKind;
  /** e.g. "Opening hours" or "Text: Holiday pie pre-orders" */
  title: string;
  details: ChangeDetail[];
}

export type RevisionSource = 'seed' | 'manual' | 'assistant' | 'undo' | 'restore';

export interface PageDTO {
  id: string;
  name: string;
  version: number;
  doc: PageDoc;
  updatedAt: string;
}

export interface RevisionDTO {
  id: number;
  version: number;
  source: RevisionSource;
  summary: string;
  createdAt: string;
  changes: ChangeItem[];
  /** Set when this revision is an undo of another one. */
  revertsRevisionId: number | null;
  /** Set when a later revision undid this one (and that undo wasn't itself undone). */
  revertedByRevisionId: number | null;
}

export interface ChatMessageDTO {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  /** The change this assistant message made, if any. */
  change: RevisionDTO | null;
}

/** One page of a list. `nextBefore` is the cursor for the next (older) page, or null if there isn't one. */
export interface Paginated<T> {
  items: T[];
  nextBefore: number | null;
}

export interface CommitResponse {
  page: PageDTO;
  /** null when the change turned out to be a no-op. */
  revision: RevisionDTO | null;
}

export interface ChatResponse {
  page: PageDTO;
  /** This turn's two messages: hers and the reply. */
  newMessages: ChatMessageDTO[];
  revision: RevisionDTO | null;
}

export interface ApiErrorBody {
  error: string;
  code: 'validation' | 'conflict' | 'not_found' | 'busy' | 'assistant_unavailable' | 'assistant_failed' | 'bad_request' | 'internal';
}
