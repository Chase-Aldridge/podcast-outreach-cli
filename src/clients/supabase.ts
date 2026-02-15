import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getRequiredEnv } from '../utils/config.js';

let _supabase: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const url = getRequiredEnv('PODCAST_OUTREACH_SUPABASE_URL');
    const key = getRequiredEnv('PODCAST_OUTREACH_SUPABASE_KEY');
    _supabase = createClient(url, key);
  }
  return _supabase;
}

// Convenience alias
const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    return (getSupabase() as any)[prop];
  },
});

// ============================================
// TYPE DEFINITIONS
// ============================================

export type PodcastPlatform = 'youtube' | 'rss' | 'apple';
export type PodcastStatus = 'pending' | 'active' | 'paused';
export type EnrichmentStatus = 'pending' | 'linkedin_found' | 'enriched' | 'not_found' | 'failed';
export type OutreachStatus = 'drafted' | 'sent' | 'accepted' | 'replied' | 'skipped';
export type DiscoveryStatus = 'pending' | 'approved' | 'rejected';

export interface Podcast {
  id: string;
  name: string;
  description: string | null;
  url: string;
  rss_url: string | null;
  platform: PodcastPlatform;
  subscriber_count: number | null;
  niche: string | null;
  status: PodcastStatus;
  discovery_method: string;
  youtube_channel_id: string | null;
  last_checked_at: string | null;
  check_interval_hours: number;
  metadata: Record<string, any>;
  created_at: string;
}

export interface Episode {
  id: string;
  podcast_id: string;
  title: string;
  description: string | null;
  published_at: string | null;
  url: string;
  duration_seconds: number | null;
  guest_extracted: boolean;
  extraction_attempted_at: string | null;
  created_at: string;
}

export interface Guest {
  id: string;
  episode_id: string;
  name: string;
  company: string | null;
  role: string | null;
  linkedin_url: string | null;
  linkedin_data: Record<string, any> | null;
  enrichment_status: EnrichmentStatus;
  confidence_score: number;
  extracted_from: string | null;
  created_at: string;
}

export interface Outreach {
  id: string;
  guest_id: string;
  message_draft: string | null;
  status: OutreachStatus;
  sent_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface DiscoveryItem {
  id: string;
  name: string;
  url: string;
  platform: PodcastPlatform | null;
  subscriber_count: number | null;
  niche: string | null;
  discovery_method: string | null;
  reason: string | null;
  status: DiscoveryStatus;
  created_at: string;
}

// Joined types for display
export interface GuestWithEpisode extends Guest {
  episode: Episode;
  podcast?: Podcast;
}

export interface OutreachWithGuest extends Outreach {
  guest: Guest & { episode: Episode & { podcast: Podcast } };
}

// ============================================
// PODCAST CRUD
// ============================================

export async function insertPodcast(data: Partial<Podcast>): Promise<Podcast> {
  const { data: row, error } = await supabase
    .from('po_podcasts')
    .insert(data)
    .select()
    .single();
  if (error) throw new Error(`Insert podcast: ${error.message}`);
  return row;
}

export async function listPodcasts(filters?: { status?: PodcastStatus; niche?: string }): Promise<Podcast[]> {
  let q = supabase.from('po_podcasts').select('*').order('created_at', { ascending: false });
  if (filters?.status) q = q.eq('status', filters.status);
  if (filters?.niche) q = q.ilike('niche', `%${filters.niche}%`);
  const { data, error } = await q;
  if (error) throw new Error(`List podcasts: ${error.message}`);
  return data || [];
}

export async function getPodcast(id: string): Promise<Podcast | null> {
  const { data, error } = await supabase.from('po_podcasts').select('*').eq('id', id).single();
  if (error) return null;
  return data;
}

export async function updatePodcast(id: string, updates: Partial<Podcast>): Promise<void> {
  const { error } = await supabase.from('po_podcasts').update(updates).eq('id', id);
  if (error) throw new Error(`Update podcast: ${error.message}`);
}

export async function getPodcastsDueForCheck(): Promise<Podcast[]> {
  // Get active podcasts where last_checked_at is null or older than check_interval_hours
  const { data, error } = await supabase
    .from('po_podcasts')
    .select('*')
    .eq('status', 'active');
  if (error) throw new Error(`Get due podcasts: ${error.message}`);

  const now = Date.now();
  return (data || []).filter(p => {
    if (!p.last_checked_at) return true;
    const elapsed = now - new Date(p.last_checked_at).getTime();
    return elapsed > (p.check_interval_hours || 24) * 60 * 60 * 1000;
  });
}

// ============================================
// EPISODE CRUD
// ============================================

export async function insertEpisode(data: Partial<Episode>): Promise<Episode | null> {
  const { data: row, error } = await supabase
    .from('po_episodes')
    .insert(data)
    .select()
    .single();
  if (error) {
    // Duplicate URL - skip silently
    if (error.code === '23505') return null;
    throw new Error(`Insert episode: ${error.message}`);
  }
  return row;
}

export async function getUnextractedEpisodes(podcastId?: string): Promise<Episode[]> {
  let q = supabase.from('po_episodes').select('*').eq('guest_extracted', false);
  if (podcastId) q = q.eq('podcast_id', podcastId);
  const { data, error } = await q.order('published_at', { ascending: false });
  if (error) throw new Error(`Get unextracted: ${error.message}`);
  return data || [];
}

export async function updateEpisode(id: string, updates: Partial<Episode>): Promise<void> {
  const { error } = await supabase.from('po_episodes').update(updates).eq('id', id);
  if (error) throw new Error(`Update episode: ${error.message}`);
}

export async function getEpisodesByPodcast(podcastId: string): Promise<Episode[]> {
  const { data, error } = await supabase
    .from('po_episodes')
    .select('*')
    .eq('podcast_id', podcastId)
    .order('published_at', { ascending: false });
  if (error) throw new Error(`Get episodes: ${error.message}`);
  return data || [];
}

// ============================================
// GUEST CRUD
// ============================================

export async function insertGuest(data: Partial<Guest>): Promise<Guest> {
  const { data: row, error } = await supabase
    .from('po_guests')
    .insert(data)
    .select()
    .single();
  if (error) throw new Error(`Insert guest: ${error.message}`);
  return row;
}

export async function listGuests(filters?: {
  enrichmentStatus?: EnrichmentStatus;
  podcastId?: string;
  unenriched?: boolean;
}): Promise<GuestWithEpisode[]> {
  let q = supabase
    .from('po_guests')
    .select('*, episode:po_episodes!inner(*, podcast:po_podcasts!inner(*))')
    .order('created_at', { ascending: false });

  if (filters?.enrichmentStatus) q = q.eq('enrichment_status', filters.enrichmentStatus);
  if (filters?.unenriched) q = q.eq('enrichment_status', 'pending');
  if (filters?.podcastId) q = q.eq('episode.podcast_id', filters.podcastId);

  const { data, error } = await q;
  if (error) throw new Error(`List guests: ${error.message}`);

  return (data || []).map((row: any) => ({
    ...row,
    episode: row.episode,
    podcast: row.episode?.podcast,
  }));
}

export async function getGuest(id: string): Promise<GuestWithEpisode | null> {
  const { data, error } = await supabase
    .from('po_guests')
    .select('*, episode:po_episodes!inner(*, podcast:po_podcasts!inner(*))')
    .eq('id', id)
    .single();
  if (error) return null;
  return { ...data, episode: data.episode, podcast: (data as any).episode?.podcast } as any;
}

export async function updateGuest(id: string, updates: Partial<Guest>): Promise<void> {
  const { error } = await supabase.from('po_guests').update(updates).eq('id', id);
  if (error) throw new Error(`Update guest: ${error.message}`);
}

export async function getGuestsForEnrichment(limit = 50): Promise<GuestWithEpisode[]> {
  const { data, error } = await supabase
    .from('po_guests')
    .select('*, episode:po_episodes!inner(*, podcast:po_podcasts!inner(*))')
    .eq('enrichment_status', 'pending')
    .gte('confidence_score', 30)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Get for enrichment: ${error.message}`);
  return (data || []).map((row: any) => ({
    ...row,
    episode: row.episode,
    podcast: row.episode?.podcast,
  }));
}

// ============================================
// OUTREACH CRUD
// ============================================

export async function insertOutreach(data: Partial<Outreach>): Promise<Outreach> {
  const { data: row, error } = await supabase
    .from('po_outreach')
    .insert(data)
    .select()
    .single();
  if (error) throw new Error(`Insert outreach: ${error.message}`);
  return row;
}

export async function listOutreach(filters?: { status?: OutreachStatus }): Promise<OutreachWithGuest[]> {
  let q = supabase
    .from('po_outreach')
    .select('*, guest:po_guests!inner(*, episode:po_episodes!inner(*, podcast:po_podcasts!inner(*)))')
    .order('created_at', { ascending: false });
  if (filters?.status) q = q.eq('status', filters.status);
  const { data, error } = await q;
  if (error) throw new Error(`List outreach: ${error.message}`);
  return (data || []).map((row: any) => ({
    ...row,
    guest: {
      ...row.guest,
      episode: { ...row.guest.episode, podcast: row.guest.episode.podcast },
    },
  }));
}

export async function updateOutreach(id: string, updates: Partial<Outreach>): Promise<void> {
  const { error } = await supabase.from('po_outreach').update(updates).eq('id', id);
  if (error) throw new Error(`Update outreach: ${error.message}`);
}

export async function getGuestsWithoutDraft(): Promise<GuestWithEpisode[]> {
  // Guests that have linkedin_url but no outreach draft yet
  const { data: guests, error: gErr } = await supabase
    .from('po_guests')
    .select('*, episode:po_episodes!inner(*, podcast:po_podcasts!inner(*))')
    .not('linkedin_url', 'is', null)
    .gte('confidence_score', 30);
  if (gErr) throw new Error(`Get undrafted: ${gErr.message}`);

  const { data: outreach, error: oErr } = await supabase
    .from('po_outreach')
    .select('guest_id');
  if (oErr) throw new Error(`Get outreach ids: ${oErr.message}`);

  const draftedIds = new Set((outreach || []).map((o: any) => o.guest_id));
  return (guests || [])
    .filter((g: any) => !draftedIds.has(g.id))
    .map((row: any) => ({
      ...row,
      episode: row.episode,
      podcast: row.episode?.podcast,
    }));
}

// ============================================
// DISCOVERY QUEUE
// ============================================

export async function insertDiscovery(data: Partial<DiscoveryItem>): Promise<DiscoveryItem> {
  const { data: row, error } = await supabase
    .from('po_discovery_queue')
    .insert(data)
    .select()
    .single();
  if (error) throw new Error(`Insert discovery: ${error.message}`);
  return row;
}

export async function listDiscoveryQueue(status: DiscoveryStatus = 'pending'): Promise<DiscoveryItem[]> {
  const { data, error } = await supabase
    .from('po_discovery_queue')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`List discovery: ${error.message}`);
  return data || [];
}

export async function updateDiscovery(id: string, updates: Partial<DiscoveryItem>): Promise<void> {
  const { error } = await supabase.from('po_discovery_queue').update(updates).eq('id', id);
  if (error) throw new Error(`Update discovery: ${error.message}`);
}

// ============================================
// CONFIG
// ============================================

export async function getConfig(key: string): Promise<any> {
  const { data, error } = await supabase.from('po_config').select('value').eq('key', key).single();
  if (error) return null;
  return data?.value;
}

export async function setConfig(key: string, value: any): Promise<void> {
  const { error } = await supabase
    .from('po_config')
    .upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Set config: ${error.message}`);
}

// ============================================
// STATS
// ============================================

export async function getStats(): Promise<Record<string, number>> {
  const [podcasts, episodes, guests, outreach] = await Promise.all([
    supabase.from('po_podcasts').select('status', { count: 'exact', head: true }),
    supabase.from('po_episodes').select('*', { count: 'exact', head: true }),
    supabase.from('po_guests').select('enrichment_status', { count: 'exact', head: false }),
    supabase.from('po_outreach').select('status', { count: 'exact', head: false }),
  ]);

  const guestRows = guests.data || [];
  const outreachRows = outreach.data || [];

  const activePodcasts = await supabase.from('po_podcasts').select('*', { count: 'exact', head: true }).eq('status', 'active');

  return {
    totalPodcasts: podcasts.count || 0,
    activePodcasts: activePodcasts.count || 0,
    totalEpisodes: episodes.count || 0,
    totalGuests: guestRows.length,
    linkedinFound: guestRows.filter((g: any) => ['linkedin_found', 'enriched'].includes(g.enrichment_status)).length,
    enriched: guestRows.filter((g: any) => g.enrichment_status === 'enriched').length,
    pending: guestRows.filter((g: any) => g.enrichment_status === 'pending').length,
    notFound: guestRows.filter((g: any) => g.enrichment_status === 'not_found').length,
    totalOutreach: outreachRows.length,
    drafted: outreachRows.filter((o: any) => o.status === 'drafted').length,
    sent: outreachRows.filter((o: any) => o.status === 'sent').length,
    accepted: outreachRows.filter((o: any) => o.status === 'accepted').length,
    replied: outreachRows.filter((o: any) => o.status === 'replied').length,
  };
}
