import RssParser from 'rss-parser';

const parser = new RssParser({
  timeout: 15000,
  headers: {
    'User-Agent': 'PodcastOutreachCLI/1.0',
  },
});

export interface RssEpisode {
  title: string;
  description: string;
  url: string;
  publishedAt: string | null;
  audioUrl: string | null;
  duration: string | null;
}

export interface RssFeedInfo {
  title: string;
  description: string;
  link: string;
  feedUrl: string;
}

/**
 * Fetch and parse an RSS feed. Returns feed info + episodes.
 */
export async function parseFeed(feedUrl: string): Promise<{ feed: RssFeedInfo; episodes: RssEpisode[] }> {
  const result = await parser.parseURL(feedUrl);

  const feed: RssFeedInfo = {
    title: result.title || '',
    description: result.description || '',
    link: result.link || feedUrl,
    feedUrl,
  };

  const episodes: RssEpisode[] = (result.items || []).map(item => ({
    title: item.title || '',
    description: item.contentSnippet || item.content || '',
    url: item.link || item.enclosure?.url || '',
    publishedAt: item.pubDate || item.isoDate || null,
    audioUrl: item.enclosure?.url || null,
    duration: item.itunes?.duration || null,
  }));

  return { feed, episodes };
}

/**
 * Get episodes published after a given date.
 */
export async function getNewEpisodes(feedUrl: string, since?: string): Promise<RssEpisode[]> {
  const { episodes } = await parseFeed(feedUrl);

  if (!since) return episodes;

  const sinceDate = new Date(since).getTime();
  return episodes.filter(ep => {
    if (!ep.publishedAt) return true; // Include if no date (be conservative)
    return new Date(ep.publishedAt).getTime() > sinceDate;
  });
}

/**
 * Try to discover RSS feed URL from a website URL.
 * Common podcast hosting platforms have predictable feed URLs.
 */
export async function discoverRssUrl(websiteUrl: string): Promise<string | null> {
  // Common patterns
  const patterns = [
    // Anchor.fm / Spotify for Podcasters
    (url: string) => url.replace(/anchor\.fm/, 'anchor.fm') + '/rss' ,
    // Buzzsprout
    (url: string) => url.match(/buzzsprout\.com\/(\d+)/)?.[0] ? `https://feeds.buzzsprout.com/${url.match(/buzzsprout\.com\/(\d+)/)?.[1]}.rss` : null,
    // Libsyn
    (url: string) => url.match(/(\w+)\.libsyn\.com/)?.[0] ? `https://${url.match(/(\w+)\.libsyn\.com/)?.[1]}.libsyn.com/rss` : null,
  ];

  // Try patterns
  for (const pattern of patterns) {
    const rssUrl = pattern(websiteUrl);
    if (rssUrl) {
      try {
        await parseFeed(rssUrl);
        return rssUrl;
      } catch {
        // Pattern didn't work, continue
      }
    }
  }

  // Try fetching the page and looking for RSS link tags
  try {
    const res = await fetch(websiteUrl, { headers: { 'User-Agent': 'PodcastOutreachCLI/1.0' } });
    const html = await res.text();
    const rssMatch = html.match(/<link[^>]+type=["']application\/rss\+xml["'][^>]+href=["']([^"']+)["']/i);
    if (rssMatch) return rssMatch[1];

    const atomMatch = html.match(/<link[^>]+type=["']application\/atom\+xml["'][^>]+href=["']([^"']+)["']/i);
    if (atomMatch) return atomMatch[1];
  } catch {
    // Could not fetch page
  }

  return null;
}

/**
 * Parse duration string (HH:MM:SS or MM:SS or seconds) to seconds.
 */
export function parseDuration(duration: string | null): number | null {
  if (!duration) return null;

  // Already seconds
  if (/^\d+$/.test(duration)) return parseInt(duration);

  const parts = duration.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}
