import { z } from 'zod';

export const chatBody = z.object({
  message: z.string().trim().min(1, 'Type a message first').max(1000),
});
