#!/usr/bin/env bun
import { Command } from 'commander';
import './utils/config.js'; // Load env vars first
import { podcastCommand } from './commands/podcast.js';
import { monitorCommand } from './commands/monitor.js';
import { guestsCommand } from './commands/guests.js';
import { enrichCommand } from './commands/enrich.js';
import { draftCommand } from './commands/draft.js';
import { queueCommand } from './commands/queue.js';
import { sendCommand } from './commands/send.js';
import { statsCommand } from './commands/stats.js';

const program = new Command();

program
  .name('podcast-outreach')
  .description('Monitor niche podcasts, extract guests, enrich with LinkedIn, draft personalized outreach')
  .version('1.0.0');

podcastCommand(program);
monitorCommand(program);
guestsCommand(program);
enrichCommand(program);
draftCommand(program);
queueCommand(program);
sendCommand(program);
statsCommand(program);

program.parse();
