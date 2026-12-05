import { createOpenAICaller } from './ai/openai.client';
import { createApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db/connection';
import { seedSamplePage } from './db/seed';
import { consoleLog } from './lib/logger';
import { createServices } from './services';

const config = loadConfig();

const createResponse = config.openaiApiKey
  ? createOpenAICaller({ apiKey: config.openaiApiKey, model: config.model, effort: config.effort })
  : null;

const services = createServices({ db: openDb(config.databasePath), createResponse, log: consoleLog });
seedSamplePage(services.pageService);

const app = createApp({ services, clientDist: config.clientDist, log: consoleLog });

app.listen(config.port, () => {
  const assistant = createResponse
    ? `on (OpenAI ${config.model}, reasoning effort ${config.effort})`
    : 'off (set OPENAI_API_KEY in .env to turn it on)';
  console.log(`Site Studio running at http://localhost:${config.port}`);
  console.log(`  data:      ${config.databasePath}`);
  console.log(`  assistant: ${assistant}`);
});
