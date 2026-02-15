import { Command } from 'commander';
import chalk from 'chalk';
import { getStats } from '../clients/supabase.js';
import { header } from '../utils/output.js';

function pct(num: number, denom: number): string {
  if (denom === 0) return chalk.dim('0%');
  return `${Math.round((num / denom) * 100)}%`;
}

export function statsCommand(program: Command) {
  program
    .command('stats')
    .description('Pipeline statistics')
    .option('-f, --format <type>', 'Output format: json or text', 'text')
    .action(async (opts) => {
      try {
        const s = await getStats();

        if (opts.format === 'json') {
          console.log(JSON.stringify(s, null, 2));
          return;
        }

        header('Podcast Outreach Pipeline');

        console.log(chalk.bold('\n  Podcasts'));
        console.log(`    Active:            ${s.activePodcasts} / ${s.totalPodcasts}`);

        console.log(chalk.bold('\n  Episodes'));
        console.log(`    Total found:       ${s.totalEpisodes}`);

        console.log(chalk.bold('\n  Guests'));
        console.log(`    Total extracted:   ${s.totalGuests}`);
        console.log(`    LinkedIn found:    ${chalk.green(String(s.linkedinFound))} (${pct(s.linkedinFound, s.totalGuests)})`);
        console.log(`    Fully enriched:    ${chalk.green(String(s.enriched))} (${pct(s.enriched, s.totalGuests)})`);
        console.log(`    Pending:           ${chalk.yellow(String(s.pending))}`);
        console.log(`    Not found:         ${chalk.dim(String(s.notFound))}`);

        console.log(chalk.bold('\n  Outreach'));
        console.log(`    Total:             ${s.totalOutreach}`);
        console.log(`    Drafted:           ${chalk.cyan(String(s.drafted))}`);
        console.log(`    Sent:              ${chalk.blue(String(s.sent))}`);
        console.log(`    Accepted:          ${chalk.green(String(s.accepted))} (${pct(s.accepted, s.sent)} of sent)`);
        console.log(`    Replied:           ${chalk.magenta(String(s.replied))} (${pct(s.replied, s.sent)} of sent)`);

        console.log();
      } catch (err: any) {
        console.error(chalk.red('Error:'), err.message);
        process.exit(1);
      }
    });
}
