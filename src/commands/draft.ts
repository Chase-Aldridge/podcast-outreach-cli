import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { getGuest, getGuestsWithoutDraft, insertOutreach } from '../clients/supabase.js';
import { draftMessage } from '../lib/message-drafter.js';
import { success, error, warn, info, header } from '../utils/output.js';

export function draftCommand(program: Command) {
  program
    .command('draft [guest-id]')
    .description('Generate personalized LinkedIn connection messages')
    .option('-a, --all', 'Draft messages for all undrafted guests with LinkedIn URLs')
    .option('-r, --regenerate', 'Regenerate draft for a specific guest')
    .action(async (guestId: string | undefined, opts) => {
      const spinner = ora('Generating messages...').start();
      try {
        let guests: any[];

        if (guestId) {
          const g = await getGuest(guestId);
          if (!g) { spinner.fail(`Guest not found: ${guestId}`); return; }
          if (!g.linkedin_url) { spinner.fail('Guest has no LinkedIn URL. Run enrich first.'); return; }
          guests = [g];
        } else if (opts.all) {
          guests = await getGuestsWithoutDraft();
        } else {
          spinner.info('Specify --all or provide a guest ID');
          return;
        }

        if (guests.length === 0) {
          spinner.info('No guests ready for drafting. Run enrich first.');
          return;
        }

        let drafted = 0;

        for (let i = 0; i < guests.length; i++) {
          const g = guests[i];
          const podcast = (g as any).podcast;
          spinner.text = `[${i + 1}/${guests.length}] Drafting for ${g.name}...`;

          try {
            const message = await draftMessage({
              guestName: g.name,
              company: g.company,
              role: g.role,
              episodeTitle: g.episode.title,
              podcastName: podcast?.name || 'Unknown Podcast',
              niche: podcast?.niche,
            });

            await insertOutreach({
              guest_id: g.id,
              message_draft: message,
              status: 'drafted',
            });

            drafted++;
            console.log();
            info(`${chalk.bold(g.name)} (${message.length} chars):`);
            console.log(`    ${chalk.cyan(message)}`);
          } catch (err: any) {
            warn(`Failed to draft for ${g.name}: ${err.message}`);
          }
        }

        spinner.stop();
        console.log();
        success(`Drafted ${drafted} message${drafted !== 1 ? 's' : ''}`);
        if (drafted > 0) {
          info('View queue: podcast-outreach queue');
        }
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
    });
}
