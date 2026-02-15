import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import {
  getPodcastsDueForCheck, getPodcast, updatePodcast,
  insertEpisode, getUnextractedEpisodes, updateEpisode, insertGuest,
  type Podcast,
} from '../clients/supabase.js';
import { getRecentVideos } from '../clients/youtube.js';
import { getNewEpisodes, parseDuration } from '../clients/rss.js';
import { extractGuest } from '../lib/guest-extractor.js';
import { header, success, error, warn, info } from '../utils/output.js';

async function fetchNewEpisodes(podcast: Podcast): Promise<number> {
  let count = 0;

  if (podcast.platform === 'youtube' && podcast.youtube_channel_id) {
    const videos = await getRecentVideos(
      podcast.youtube_channel_id,
      podcast.last_checked_at || undefined,
      20,
    );

    for (const video of videos) {
      const ep = await insertEpisode({
        podcast_id: podcast.id,
        title: video.title,
        description: video.description,
        published_at: video.publishedAt,
        url: video.url,
      });
      if (ep) count++;
    }
  } else if (podcast.rss_url) {
    // On first check, only look back 30 days (avoid pulling entire back catalog)
    const since = podcast.last_checked_at || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const episodes = await getNewEpisodes(podcast.rss_url, since);

    for (const ep of episodes) {
      const inserted = await insertEpisode({
        podcast_id: podcast.id,
        title: ep.title,
        description: ep.description,
        published_at: ep.publishedAt,
        url: ep.url,
        duration_seconds: parseDuration(ep.duration),
      });
      if (inserted) count++;
    }
  }

  return count;
}

async function extractGuestsFromEpisodes(podcastId?: string): Promise<number> {
  const episodes = await getUnextractedEpisodes(podcastId);
  let extracted = 0;

  for (const ep of episodes) {
    try {
      const result = await extractGuest(ep.title, ep.description || '');

      if (result.guest_name && result.confidence_score >= 30) {
        await insertGuest({
          episode_id: ep.id,
          name: result.guest_name,
          company: result.company,
          role: result.role,
          confidence_score: result.confidence_score,
          extracted_from: result.extracted_from,
          enrichment_status: 'pending',
        });
        extracted++;
      }

      await updateEpisode(ep.id, {
        guest_extracted: true,
        extraction_attempted_at: new Date().toISOString(),
      });
    } catch (err: any) {
      // Mark as attempted even on error so we don't retry forever
      await updateEpisode(ep.id, {
        extraction_attempted_at: new Date().toISOString(),
      });
      warn(`Failed to extract guest from "${ep.title}": ${err.message}`);
    }
  }

  return extracted;
}

export function monitorCommand(program: Command) {
  program
    .command('monitor')
    .description('Check feeds for new episodes and extract guests')
    .option('-f, --force', 'Check all active podcasts regardless of schedule')
    .option('-p, --podcast <id>', 'Check a specific podcast')
    .action(async (opts) => {
      const spinner = ora('Checking podcast feeds...').start();
      try {
        let podcasts: Podcast[];

        if (opts.podcast) {
          const p = await getPodcast(opts.podcast);
          if (!p) { spinner.fail(`Podcast not found: ${opts.podcast}`); return; }
          podcasts = [p];
        } else if (opts.force) {
          podcasts = (await getPodcastsDueForCheck());
          // For force, re-fetch all active
          const { listPodcasts } = await import('../clients/supabase.js');
          podcasts = await listPodcasts({ status: 'active' });
        } else {
          podcasts = await getPodcastsDueForCheck();
        }

        if (podcasts.length === 0) {
          spinner.info('No podcasts due for check');
          return;
        }

        let totalNew = 0;
        let totalGuests = 0;

        for (const podcast of podcasts) {
          spinner.text = `Checking ${podcast.name}...`;
          try {
            const newEpisodes = await fetchNewEpisodes(podcast);
            totalNew += newEpisodes;

            // Update last checked
            await updatePodcast(podcast.id, {
              last_checked_at: new Date().toISOString(),
            } as any);

            if (newEpisodes > 0) {
              info(`${podcast.name}: ${newEpisodes} new episode${newEpisodes > 1 ? 's' : ''}`);
            }
          } catch (err: any) {
            warn(`Failed to check ${podcast.name}: ${err.message}`);
          }

          // Small delay between feeds
          await new Promise(r => setTimeout(r, 1000));
        }

        // Extract guests from all unextracted episodes
        spinner.text = 'Extracting guests from unprocessed episodes...';
        totalGuests = await extractGuestsFromEpisodes(opts.podcast);

        spinner.stop();
        header('Monitor Summary');
        console.log(`  Podcasts checked: ${podcasts.length}`);
        console.log(`  New episodes: ${totalNew}`);
        console.log(`  Guests extracted: ${totalGuests}`);
        if (totalGuests > 0) {
          info('Run "podcast-outreach enrich --all" to find LinkedIn profiles');
        }
      } catch (err: any) {
        spinner.fail(err.message);
        process.exit(1);
      }
    });
}
