import { z } from 'zod';
import { opSchema } from '@site-studio/shared';

export const applyOpsBody = z.object({
  ops: z.array(opSchema).min(1).max(50),
});
