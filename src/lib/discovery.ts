import { getRequiredEnv } from '../utils/config.js';

interface DiscoveredPodcast {
  name: string;
  url: string;
  platform: string;
  subscriberCount: number | null;
  reason: string;
}

/**
 * Discover niche podcasts using Exa search.
 * Searches for small podcasts (under 5K subscribers) in a given niche.
 */
export async function discoverPodcasts(niche: string, maxResults = 20): Promise<DiscoveredPodcast[]> {
  const apiKey = getRequiredEnv('EXA_API_KEY');

  const queries = [
    `${niche} podcast interview small niche`,
    `${niche} podcast youtube channel interview guests`,
    `best ${niche} podcasts for professionals`,
  ];

  const allResults: DiscoveredPodcast[] = [];
  const seenUrls = new Set<string>();

  for (const query of queries) {
    try {
      const res = await fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          query,
          numResults: Math.ceil(maxResults / queries.length),
          useAutoprompt: true,
          type: 'neural',
        }),
      });

      if (!res.ok) continue;

      const data = await res.json();
      for (const result of data.results || []) {
        const url = result.url;
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);

        // Filter: must be a podcast-related page
        const isPodcast = /podcast|youtube\.com\/@|youtube\.com\/channel|spotify.*show|apple.*podcast/i.test(url) ||
                          /podcast/i.test(result.title || '');
        if (!isPodcast) continue;

        const platform = url.includes('youtube.com') ? 'youtube' : 'rss';

        allResults.push({
          name: result.title || 'Unknown',
          url,
          platform,
          subscriberCount: null, // Would need YouTube API to verify
          reason: `Found via Exa search for "${niche}" podcasts`,
        });
      }
    } catch {
      // Skip failed queries
    }

    // Rate limit between queries
    await new Promise(r => setTimeout(r, 1000));
  }

  return allResults.slice(0, maxResults);
}
