import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import {
  insertPodcast, listPodcasts, updatePodcast,
  insertDiscovery, listDiscoveryQueue, updateDiscovery,
  type Podcast,
} from '../clients/supabase.js';
import { resolveChannelId, getChannelInfo } from '../clients/youtube.js';
import { parseFeed, discoverRssUrl } from '../clients/rss.js';
import { discoverPodcasts } from '../lib/discovery.js';
import { header, success, error, warn, info, truncate, formatDate, statusColor } from '../utils/output.js';

function detectPlatform(url: string): 'youtube' | 'rss' {
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
  return 'rss';
}

export function podcastCommand(program: Command) {
  const cmd = program
    .command('podcast')
    .description('Manage tracked podcasts');

  // ── ADD ──
  cmd
    .command('add <url>')
    .description('Add a podcast to track')
    .option('-n, --niche <niche>', 'Niche/category')
    .option('-r, --rss <url>', 'RSS feed URL (auto-detected if not provided)')
    .option('--interval <hours>', 'Check interval in hours', '24')
    .action(async (url: string, opts) => {
      const spinner = ora('Detecting podcast...').start();
      try {
        const platform = detectPlatform(url);
        let name = '';
        let description = '';
        let subscriberCount: number | null = null;
        let youtubeChannelId: string | null = null;
        let rssUrl = opts.rss || null;

        if (platform === 'youtube') {
          spinner.text = 'Resolving YouTube channel...';
          youtubeChannelId = await resolveChannelId(url);
          const channelInfo = await getChannelInfo(youtubeChannelId);
          name = channelInfo.title;
          description = channelInfo.description;
          subscriberCount = channelInfo.subscriberCount;
          spinner.text = `Found: ${name} (${subscriberCount?.toLocaleString()} subs)`;
        } else {
          // RSS feed
          if (!rssUrl) {
            spinner.text = 'Discovering RSS feed...';
            rssUrl = await discoverRssUrl(url);
            if (!rssUrl) {
              // Assume the URL itself is the RSS feed
              rssUrl = url;
            }
          }
          spinner.text = 'Parsing RSS feed...';
          const { feed } = await parseFeed(rssUrl);
          name = feed.title;
          description = feed.description;
        }

        const podcast = await insertPodcast({
          name,
          description,
          url,
          rss_url: rssUrl,
          platform,
          subscriber_count: subscriberCount,
          niche: opts.niche || null,
          status: 'active',
          discovery_method: 'manual',
          youtube_channel_id: youtubeChannelId,
          check_interval_hours: parseInt(opts.interval),
        });

        spinner.stop();
        success(`Added podcast: ${chalk.bold(name)}`);
        console.log(`  ID: ${podcast.id}`);
        console.log(`  Platform: ${platform}`);
        if (subscriberCount) console.log(`  Subscribers: ${subscriberCount.toLocaleString()}`);
        if (rssUrl) console.log(`  RSS: ${rssUrl}`);
        console.log(`  Niche: ${opts.niche || chalk.dim('not set')}`);
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
    });

  // ── LIST ──
  cmd
    .command('list')
    .description('List tracked podcasts')
    .option('-s, --status <status>', 'Filter by status (active/paused/pending)')
    .option('-n, --niche <niche>', 'Filter by niche')
    .action(async (opts) => {
      try {
        const podcasts = await listPodcasts({
          status: opts.status,
          niche: opts.niche,
        });

        header(`Tracked Podcasts (${podcasts.length})`);

        if (podcasts.length === 0) {
          console.log(chalk.dim('  No podcasts found. Add one with: podcast-outreach podcast add <url>'));
          return;
        }

        for (const p of podcasts) {
          const subs = p.subscriber_count ? `${p.subscriber_count.toLocaleString()} subs` : 'unknown subs';
          console.log(
            `  ${statusColor(p.status)} ${chalk.bold(p.name)} (${p.platform}, ${subs})`,
          );
          console.log(
            `    ${chalk.dim(p.id.slice(0, 8))} | Niche: ${p.niche || '-'} | Last checked: ${formatDate(p.last_checked_at)}`,
          );
        }
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });

  // ── DISCOVER ──
  cmd
    .command('discover')
    .description('Auto-discover niche podcasts via Exa search')
    .option('-n, --niche <niche>', 'Niche to search', 'AI/Automation')
    .option('-m, --max <count>', 'Max results', '20')
    .action(async (opts) => {
      const spinner = ora(`Searching for ${opts.niche} podcasts...`).start();
      try {
        const results = await discoverPodcasts(opts.niche, parseInt(opts.max));
        spinner.stop();

        if (results.length === 0) {
          warn('No new podcasts discovered');
          return;
        }

        header(`Discovered ${results.length} Podcasts`);
        let added = 0;
        for (const r of results) {
          try {
            await insertDiscovery({
              name: r.name,
              url: r.url,
              platform: r.platform as any,
              subscriber_count: r.subscriberCount,
              niche: opts.niche,
              discovery_method: 'exa',
              reason: r.reason,
              status: 'pending',
            });
            added++;
            console.log(`  ${chalk.yellow('pending')} ${r.name} - ${r.reason}`);
          } catch {
            // Likely duplicate, skip
          }
        }
        success(`Added ${added} podcasts to discovery queue`);
        info('Review with: podcast-outreach podcast approve');
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
    });

  // ── APPROVE ──
  cmd
    .command('approve [id]')
    .description('Approve a discovered podcast (or list pending)')
    .action(async (id?: string) => {
      try {
        if (id) {
          await updateDiscovery(id, { status: 'approved' } as any);
          // TODO: could auto-add to po_podcasts here
          success(`Approved ${id}`);
          return;
        }

        const pending = await listDiscoveryQueue('pending');
        if (pending.length === 0) {
          info('No pending discoveries. Run: podcast-outreach podcast discover');
          return;
        }

        header(`Pending Discoveries (${pending.length})`);
        for (const d of pending) {
          const subs = d.subscriber_count ? `${d.subscriber_count.toLocaleString()} subs` : '?';
          console.log(`  ${chalk.dim(d.id.slice(0, 8))} ${chalk.bold(d.name)} (${subs})`);
          console.log(`    ${d.url}`);
          if (d.reason) console.log(`    ${chalk.dim(d.reason)}`);
          console.log();
        }
        info('Approve: podcast-outreach podcast approve <id>');
        info('Reject: podcast-outreach podcast reject <id>');
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });

  // ── REJECT ──
  cmd
    .command('reject <id>')
    .description('Reject a discovered podcast')
    .action(async (id: string) => {
      try {
        await updateDiscovery(id, { status: 'rejected' } as any);
        success(`Rejected ${id}`);
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });

  // ── PAUSE / RESUME ──
  cmd
    .command('pause <id>')
    .description('Pause monitoring a podcast')
    .action(async (id: string) => {
      try {
        await updatePodcast(id, { status: 'paused' } as any);
        success(`Paused podcast ${id}`);
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });

  cmd
    .command('resume <id>')
    .description('Resume monitoring a paused podcast')
    .action(async (id: string) => {
      try {
        await updatePodcast(id, { status: 'active' } as any);
        success(`Resumed podcast ${id}`);
      } catch (err: any) {
        error(err.message);
        process.exit(1);
      }
    });
}
