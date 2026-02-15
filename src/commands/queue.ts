import { Command } from 'commander';
import chalk from 'chalk';
import { listOutreach } from '../clients/supabase.js';
import { header, truncate, statusColor, formatDate } from '../utils/output.js';

export function queueCommand(program: Command) {
  program
    .command('queue')
    .description('View outreach queue')
    .option('-s, --status <status>', 'Filter by status (drafted/sent/accepted/replied)')
    .option('-l, --limit <n>', 'Max results', '30')
    .action(async (opts) => {
      try {
        const outreach = await listOutreach({ status: opts.status || 'drafted' });
        const limited = outreach.slice(0, parseInt(opts.limit));
        const status = opts.status || 'drafted';

        header(`Outreach Queue - ${status} (${limited.length})`);

        if (limited.length === 0) {
          console.log(chalk.dim(`  No ${status} messages. Run: podcast-outreach draft --all`));
          return;
        }

        for (const o of limited) {
          const g = o.guest;
          const ep = g.episode;
          const p = ep.podcast;

          console.log(`  ${chalk.bold(g.name)}${g.company ? ` @ ${g.company}` : ''}`);
          console.log(`    Episode: ${chalk.dim(truncate(ep.title, 60))}`);
          console.log(`    Podcast: ${p.name}`);
          if (g.linkedin_url) {
            console.log(`    LinkedIn: ${chalk.blue(g.linkedin_url)}`);
          }
          console.log(`    Message: ${chalk.cyan(o.message_draft || '')}`);
          console.log(`    ID: ${chalk.dim(o.id)} | ${statusColor(o.status)}${o.sent_at ? ` | Sent: ${formatDate(o.sent_at)}` : ''}`);
          console.log();
        }

        if (status === 'drafted') {
          console.log(chalk.dim('  Mark as sent: podcast-outreach send <id>'));
        }
      } catch (err: any) {
        console.error(chalk.red('Error:'), err.message);
        process.exit(1);
      }
    });
}
