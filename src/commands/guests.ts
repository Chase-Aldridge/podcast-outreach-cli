import { Command } from 'commander';
import chalk from 'chalk';
import { listGuests } from '../clients/supabase.js';
import { header, truncate, statusColor } from '../utils/output.js';

export function guestsCommand(program: Command) {
  program
    .command('guests')
    .description('List extracted guests')
    .option('-u, --unenriched', 'Show only unenriched guests')
    .option('-p, --podcast <id>', 'Filter by podcast')
    .option('-l, --limit <n>', 'Max results', '50')
    .action(async (opts) => {
      try {
        const guests = await listGuests({
          unenriched: opts.unenriched,
          podcastId: opts.podcast,
        });

        const limited = guests.slice(0, parseInt(opts.limit));
        header(`Guests (${limited.length}${guests.length > limited.length ? ` of ${guests.length}` : ''})`);

        if (limited.length === 0) {
          console.log(chalk.dim('  No guests found. Run: podcast-outreach monitor'));
          return;
        }

        for (const g of limited) {
          const podcast = (g as any).podcast;
          const ep = g.episode;
          const conf = g.confidence_score >= 80 ? chalk.green(`${g.confidence_score}%`) :
                       g.confidence_score >= 50 ? chalk.yellow(`${g.confidence_score}%`) :
                       chalk.red(`${g.confidence_score}%`);

          console.log(
            `  ${chalk.bold(g.name)}${g.company ? ` @ ${g.company}` : ''}${g.role ? ` (${g.role})` : ''}`
          );
          console.log(
            `    ${statusColor(g.enrichment_status)} | Conf: ${conf} | ${chalk.dim(truncate(ep.title, 50))}`
          );
          if (g.linkedin_url) {
            console.log(`    ${chalk.blue(g.linkedin_url)}`);
          }
          console.log(`    ${chalk.dim(g.id.slice(0, 8))} | Podcast: ${podcast?.name || 'unknown'}`);
          console.log();
        }
      } catch (err: any) {
        console.error(chalk.red('Error:'), err.message);
        process.exit(1);
      }
    });
}
