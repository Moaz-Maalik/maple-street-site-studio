import { z } from 'zod';

export const listMessagesQuery = z.object({
  /** Return the messages before this message id (the next, older page of the chat). */
  before: z.coerce.number().int().positive().optional(),
});

export const chatBody = z.object({
  message: z.string().trim().min(1, 'Type a message first').max(1000),
});
