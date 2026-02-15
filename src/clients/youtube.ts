import { getOptionalEnv } from '../utils/config.js';

const BASE = 'https://www.googleapis.com/youtube/v3';

function getApiKey(): string {
  const key = getOptionalEnv('YOUTUBE_API_KEY');
  if (!key) throw new Error('YOUTUBE_API_KEY not set. Add it to your .env file. Enable YouTube Data API v3 in Google Cloud Console.');
  return key;
}

export interface YouTubeChannel {
  id: string;
  title: string;
  description: string;
  subscriberCount: number;
  videoCount: number;
  customUrl?: string;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  url: string;
  duration?: string;
}

/**
 * Extract channel ID from various YouTube URL formats.
 * Supports: /channel/ID, /c/name, /@handle, /user/name
 */
export async function resolveChannelId(url: string): Promise<string> {
  const apiKey = getApiKey();

  // Direct channel ID
  const channelMatch = url.match(/youtube\.com\/channel\/(UC[\w-]+)/);
  if (channelMatch) return channelMatch[1];

  // Handle or custom URL - need to search for it
  const handleMatch = url.match(/youtube\.com\/@([\w-]+)/);
  const customMatch = url.match(/youtube\.com\/c\/([\w-]+)/);
  const userMatch = url.match(/youtube\.com\/user\/([\w-]+)/);
  const query = handleMatch?.[1] || customMatch?.[1] || userMatch?.[1];

  if (!query) throw new Error(`Could not parse YouTube URL: ${url}`);

  // Use search to find the channel
  const searchUrl = `${BASE}/search?part=snippet&type=channel&q=${encodeURIComponent(query)}&key=${apiKey}`;
  const res = await fetch(searchUrl);
  if (!res.ok) throw new Error(`YouTube API error: ${res.status} ${await res.text()}`);
  const data = await res.json();

  if (!data.items?.length) throw new Error(`Channel not found for: ${query}`);

  // Try to match handle exactly
  for (const item of data.items) {
    const channelId = item.snippet?.channelId || item.id?.channelId;
    if (channelId) return channelId;
  }

  throw new Error(`Could not resolve channel ID for: ${url}`);
}

/**
 * Get channel metadata (name, subscriber count, etc)
 */
export async function getChannelInfo(channelId: string): Promise<YouTubeChannel> {
  const apiKey = getApiKey();
  const url = `${BASE}/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube API error: ${res.status}`);
  const data = await res.json();

  if (!data.items?.length) throw new Error(`Channel not found: ${channelId}`);

  const item = data.items[0];
  return {
    id: channelId,
    title: item.snippet.title,
    description: item.snippet.description,
    subscriberCount: parseInt(item.statistics.subscriberCount || '0'),
    videoCount: parseInt(item.statistics.videoCount || '0'),
    customUrl: item.snippet.customUrl,
  };
}

/**
 * Search for recent videos on a channel since a given date.
 * Costs 100 quota units per call.
 */
export async function getRecentVideos(
  channelId: string,
  since?: string,
  maxResults = 10
): Promise<YouTubeVideo[]> {
  const apiKey = getApiKey();
  let url = `${BASE}/search?part=snippet&channelId=${channelId}&type=video&order=date&maxResults=${maxResults}&key=${apiKey}`;
  if (since) {
    url += `&publishedAfter=${new Date(since).toISOString()}`;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube API error: ${res.status} ${await res.text()}`);
  const data = await res.json();

  return (data.items || []).map((item: any) => ({
    id: item.id.videoId,
    title: item.snippet.title,
    description: item.snippet.description,
    publishedAt: item.snippet.publishedAt,
    url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
  }));
}
