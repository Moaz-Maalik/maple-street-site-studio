/** Typed fetch wrapper: one function per API endpoint. The only place the client talks to the server. */
import { ValidationError } from '@site-studio/shared';
import type {
  ApiErrorBody,
  ChatMessageDTO,
  ChatResponse,
  CommitResponse,
  Op,
  PageDTO,
  Paginated,
  RevisionDTO,
} from '@site-studio/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorBody['code'] | 'network',
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', 'Can’t reach the server. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = data as Partial<ApiErrorBody> | null;
    throw new ApiError(res.status, err?.code ?? 'internal', err?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

const page = (id: string) => `/api/pages/${encodeURIComponent(id)}`;

export const api = {
  page: (id: string) => request<PageDTO>('GET', page(id)),
  revisions: (id: string, before?: number) =>
    request<Paginated<RevisionDTO>>('GET', `${page(id)}/revisions${before ? `?before=${before}` : ''}`),
  messages: (id: string, before?: number) =>
    request<Paginated<ChatMessageDTO>>('GET', `${page(id)}/messages${before ? `?before=${before}` : ''}`),
  ops: (id: string, ops: Op[]) => request<CommitResponse>('POST', `${page(id)}/ops`, { ops }),
  /** `requestId` is sent as the Idempotency-Key: a retry with the same key isn't applied twice. */
  chat: (id: string, message: string, requestId: string) =>
    request<ChatResponse>('POST', `${page(id)}/chat`, { message }, { 'idempotency-key': requestId }),
  undo: (id: string, revisionId: number) =>
    request<CommitResponse>('POST', `${page(id)}/revisions/${revisionId}/undo`),
  restore: (id: string, revisionId: number) =>
    request<CommitResponse>('POST', `${page(id)}/revisions/${revisionId}/restore`),
};

/** A message the owner can act on, for any error from the API or from a rule check. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof ValidationError) return error.message;
  return 'Something went wrong. Please try again.';
}
