import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Load .env from the repo root if present. Real environment variables win.
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch {
  // no .env file — fine, everything has a default or is optional
}

const EFFORTS = ['none', 'low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORTS)[number];

function readEffort(value: string | undefined): Effort {
  return EFFORTS.includes(value as Effort) ? (value as Effort) : 'low';
}

export interface AppConfig {
  port: number;
  databasePath: string;
  clientDist: string;
  openaiApiKey: string | undefined;
  model: string;
  effort: Effort;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT) || 8787,
    databasePath: path.resolve(ROOT_DIR, env.DATABASE_PATH || 'data/site-studio.db'),
    clientDist: path.join(ROOT_DIR, 'client/dist'),
    openaiApiKey: env.OPENAI_API_KEY?.trim() || undefined,
    model: env.OPENAI_MODEL?.trim() || 'gpt-5.5',
    effort: readEffort(env.AI_EFFORT),
  };
}
