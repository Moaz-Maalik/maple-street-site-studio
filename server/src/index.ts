import { SAMPLE_BUSINESS_NAME, SAMPLE_PAGE_ID, samplePage } from '@site-studio/shared';
import { createOpenAICaller } from './ai/openai';
import { createApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { PageStore } from './store';

const config = loadConfig();
const store = new PageStore(openDb(config.databasePath));
store.ensurePage(SAMPLE_PAGE_ID, SAMPLE_BUSINESS_NAME, samplePage());

const createResponse = config.openaiApiKey
  ? createOpenAICaller({ apiKey: config.openaiApiKey, model: config.model, effort: config.effort })
  : null;

const app = createApp({
  store,
  createResponse,
  clientDist: config.clientDist,
  log: (message, extra) => console.error(`[site-studio] ${message}`, extra ?? ''),
});

app.listen(config.port, () => {
  const assistant = createResponse
    ? `on (OpenAI ${config.model}, reasoning effort ${config.effort})`
    : 'off (set OPENAI_API_KEY in .env to turn it on)';
  console.log(`Site Studio running at http://localhost:${config.port}`);
  console.log(`  data:      ${config.databasePath}`);
  console.log(`  assistant: ${assistant}`);
});
