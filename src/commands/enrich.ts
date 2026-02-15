import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { getGuest, getGuestsForEnrichment, updateGuest } from '../clients/supabase.js';
import { findLinkedIn } from '../lib/linkedin-finder.js';
import { success, error, warn, info, header } from '../utils/output.js';

export function enrichCommand(program: Command) {
  program
    .command('enrich [guest-id]')
    .description('Find LinkedIn profiles for extracted guests')
    .option('-a, --all', 'Process all pending guests')
    .option('-l, --limit <n>', 'Max guests to process', '20')
    .action(async (guestId: string | undefined, opts) => {
      const spinner = ora('Enriching guests...').start();
      try {
        let guests: any[];

        if (guestId) {
          const g = await getGuest(guestId);
          if (!g) { spinner.fail(`Guest not found: ${guestId}`); return; }
          guests = [g];
        } else if (opts.all) {
          guests = await getGuestsForEnrichment(parseInt(opts.limit));
        } else {
          spinner.info('Specify --all or provide a guest ID');
          return;
        }

        if (guests.length === 0) {
          spinner.info('No pending guests to enrich');
          return;
        }

        let found = 0;
        let notFound = 0;
        let failed = 0;

        for (let i = 0; i < guests.length; i++) {
          const g = guests[i];
          spinner.text = `[${i + 1}/${guests.length}] Searching for ${g.name}...`;

          try {
            const result = await findLinkedIn(g.name, g.company, g.role);

            if (result) {
              await updateGuest(g.id, {
                linkedin_url: result.url,
                enrichment_status: 'linkedin_found',
              });
              found++;
              info(`${g.name} -> ${chalk.blue(result.url)} (score: ${result.score})`);
            } else {
              await updateGuest(g.id, { enrichment_status: 'not_found' });
              notFound++;
            }
          } catch (err: any) {
            await updateGuest(g.id, { enrichment_status: 'failed' });
            failed++;
            warn(`${g.name}: ${err.message}`);
          }
        }

        spinner.stop();
        header('Enrichment Summary');
        console.log(`  LinkedIn found: ${chalk.green(String(found))}`);
        console.log(`  Not found: ${chalk.dim(String(notFound))}`);
        if (failed > 0) console.log(`  Failed: ${chalk.red(String(failed))}`);

        if (found > 0) {
          info('Run "podcast-outreach draft --all" to generate messages');
        }
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
    });
}
