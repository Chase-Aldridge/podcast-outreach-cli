-- Podcast Outreach CLI - Database Schema
-- Run against Supabase SQL Editor

-- Tracked podcasts
CREATE TABLE IF NOT EXISTS po_podcasts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text,
  url text NOT NULL,
  rss_url text,
  platform text NOT NULL CHECK (platform IN ('youtube', 'rss', 'apple')),
  subscriber_count integer,
  niche text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'paused')),
  discovery_method text DEFAULT 'manual' CHECK (discovery_method IN ('manual', 'auto')),
  youtube_channel_id text,
  last_checked_at timestamptz,
  check_interval_hours integer DEFAULT 24,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- Detected episodes
CREATE TABLE IF NOT EXISTS po_episodes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  podcast_id uuid NOT NULL REFERENCES po_podcasts(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  published_at timestamptz,
  url text NOT NULL,
  duration_seconds integer,
  guest_extracted boolean DEFAULT false,
  extraction_attempted_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS po_episodes_url_idx ON po_episodes(url);

-- Extracted guests
CREATE TABLE IF NOT EXISTS po_guests (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  episode_id uuid NOT NULL REFERENCES po_episodes(id) ON DELETE CASCADE,
  name text NOT NULL,
  company text,
  role text,
  linkedin_url text,
  linkedin_data jsonb,
  enrichment_status text NOT NULL DEFAULT 'pending'
    CHECK (enrichment_status IN ('pending', 'linkedin_found', 'enriched', 'not_found', 'failed')),
  confidence_score integer DEFAULT 0 CHECK (confidence_score >= 0 AND confidence_score <= 100),
  extracted_from text CHECK (extracted_from IN ('title', 'description', 'transcript')),
  created_at timestamptz DEFAULT now()
);

-- Outreach messages and tracking
CREATE TABLE IF NOT EXISTS po_outreach (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  guest_id uuid NOT NULL REFERENCES po_guests(id) ON DELETE CASCADE,
  message_draft text,
  status text NOT NULL DEFAULT 'drafted'
    CHECK (status IN ('drafted', 'sent', 'accepted', 'replied', 'skipped')),
  sent_at timestamptz,
  notes text,
  created_at timestamptz DEFAULT now()
);

-- Only one active outreach per guest (excluding skipped)
CREATE UNIQUE INDEX IF NOT EXISTS po_outreach_active_guest_idx
  ON po_outreach(guest_id) WHERE status != 'skipped';

-- Auto-discovered podcasts pending approval
CREATE TABLE IF NOT EXISTS po_discovery_queue (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  url text NOT NULL,
  platform text CHECK (platform IN ('youtube', 'rss', 'apple')),
  subscriber_count integer,
  niche text,
  discovery_method text,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz DEFAULT now()
);

-- System configuration (key/value)
CREATE TABLE IF NOT EXISTS po_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz DEFAULT now()
);

-- Seed default config
INSERT INTO po_config (key, value) VALUES
  ('niches', '["AI/Automation", "MSP", "IT Services", "SaaS", "Cybersecurity"]'::jsonb),
  ('subscriber_threshold', '5000'::jsonb),
  ('message_templates', '{"default": "Hi {guest_name}, congrats on your appearance on {podcast_name}! Your insights on {topic} really resonated. Would love to connect."}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS po_episodes_podcast_id_idx ON po_episodes(podcast_id);
CREATE INDEX IF NOT EXISTS po_episodes_published_at_idx ON po_episodes(published_at DESC);
CREATE INDEX IF NOT EXISTS po_guests_episode_id_idx ON po_guests(episode_id);
CREATE INDEX IF NOT EXISTS po_guests_enrichment_status_idx ON po_guests(enrichment_status);
CREATE INDEX IF NOT EXISTS po_outreach_status_idx ON po_outreach(status);
CREATE INDEX IF NOT EXISTS po_podcasts_status_idx ON po_podcasts(status);
