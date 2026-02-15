import { config } from 'dotenv';
import { resolve } from 'path';

// Load .env from project root first (takes precedence), then home directory fallback
const projectRoot = resolve(import.meta.dir, '..', '..');
config({ path: resolve(projectRoot, '.env') });
config({ path: resolve(process.env.HOME || '', '.claude', '.env') });

export function getRequiredEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    console.error(`Missing ${key}. Add it to your .env file (see .env.example)`);
    process.exit(1);
  }
  return val;
}

export function getOptionalEnv(key: string): string | undefined {
  return process.env[key];
}

export const ENV = {
  SUPABASE_URL: () => getRequiredEnv('PODCAST_OUTREACH_SUPABASE_URL'),
  SUPABASE_KEY: () => getRequiredEnv('PODCAST_OUTREACH_SUPABASE_KEY'),
  ANTHROPIC_API_KEY: () => getRequiredEnv('ANTHROPIC_API_KEY'),
  EXA_API_KEY: () => getRequiredEnv('EXA_API_KEY'),
  YOUTUBE_API_KEY: () => getOptionalEnv('YOUTUBE_API_KEY'),
  BRIGHTDATA_API_TOKEN: () => getOptionalEnv('BRIGHTDATA_API_TOKEN'),
};
