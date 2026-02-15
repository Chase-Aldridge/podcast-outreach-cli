import chalk from 'chalk';

export function header(text: string) {
  console.log(`\n${chalk.bold(text)}`);
  console.log('─'.repeat(50));
}

export function success(text: string) {
  console.log(chalk.green('✓'), text);
}

export function error(text: string) {
  console.error(chalk.red('✗'), text);
}

export function warn(text: string) {
  console.log(chalk.yellow('!'), text);
}

export function info(text: string) {
  console.log(chalk.blue('i'), text);
}

export function dim(text: string) {
  return chalk.dim(text);
}

export function table(rows: Record<string, any>[]) {
  if (rows.length === 0) {
    console.log(chalk.dim('  No results'));
    return;
  }
  console.table(rows);
}

export function truncate(str: string, max: number): string {
  if (!str) return '';
  return str.length > max ? str.slice(0, max - 1) + '...' : str;
}

export function formatDate(dateStr: string | null): string {
  if (!dateStr) return chalk.dim('never');
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function statusColor(status: string): string {
  const colors: Record<string, (s: string) => string> = {
    active: chalk.green,
    pending: chalk.yellow,
    paused: chalk.dim,
    drafted: chalk.cyan,
    sent: chalk.blue,
    accepted: chalk.green,
    replied: chalk.magenta,
    skipped: chalk.dim,
    enriched: chalk.green,
    linkedin_found: chalk.cyan,
    not_found: chalk.red,
    failed: chalk.red,
    approved: chalk.green,
    rejected: chalk.red,
  };
  return (colors[status] || chalk.white)(status);
}
