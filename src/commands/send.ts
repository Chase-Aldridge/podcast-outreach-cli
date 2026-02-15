import { Command } from 'commander';
import chalk from 'chalk';
import { updateOutreach } from '../clients/supabase.js';
import { success, error } from '../utils/output.js';

export function sendCommand(program: Command) {
  program
    .command('send <outreach-id>')
    .description('Mark outreach as sent/accepted/replied')
    .option('--accepted', 'Mark as connection accepted')
    .option('--replied', 'Mark as replied to')
    .option('--skip', 'Skip this guest')
    .option('-n, --notes <notes>', 'Add notes')
    .action(async (id: string, opts) => {
      try {
        let status: string;
        if (opts.accepted) status = 'accepted';
        else if (opts.replied) status = 'replied';
        else if (opts.skip) status = 'skipped';
        else status = 'sent';

        const updates: any = { status };
        if (status === 'sent') updates.sent_at = new Date().toISOString();
        if (opts.notes) updates.notes = opts.notes;

        await updateOutreach(id, updates);
        success(`Marked ${id.slice(0, 8)} as ${chalk.bold(status)}`);
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });
}
