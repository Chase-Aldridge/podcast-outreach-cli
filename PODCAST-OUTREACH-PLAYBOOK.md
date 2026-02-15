# The Podcast Guest Outreach Playbook

A complete guide to building an automated pipeline that monitors niche podcasts, identifies guests, finds their LinkedIn profiles, and drafts personalized connection requests.

---

## Part 1: The Strategy

Most people on LinkedIn send cold connection requests that sound like this: "Hey, I'd love to connect and explore synergies." Those get ignored. The strategy behind this tool is different. Instead of cold outreach, you reach out to people who just did something public and specific: they appeared as a guest on a podcast.

**Why this works:**

- **Specificity wins.** You reference the exact episode they were on. That alone puts you ahead of 95% of connection requests.
- **Timing matters.** Guests on small shows rarely get post-episode engagement. When you reach out within days of the episode airing, you stand out.
- **Small shows are the sweet spot.** Podcasts with under 5,000 subscribers have guests who are accessible, relevant to your niche, and not drowning in inbound messages.
- **The approach is peer-to-peer, not pitch-to-prospect.** You congratulate them on the episode, reference something specific, and position yourself as a fellow professional in their space. No pitch. No ask. Just genuine connection.

**The pipeline at a glance:**

```
Track Podcasts --> Monitor New Episodes --> Extract Guest Names
      |                                         |
      v                                         v
Find LinkedIn Profiles <--- AI Guest Detection (Claude)
      |
      v
Draft Personalized Messages --> Review Queue --> Send on LinkedIn
      |
      v
Track: Sent --> Accepted --> Replied
```

The entire pipeline runs from the command line. You add podcasts once, then the system monitors them automatically, extracts guests, finds their LinkedIn profiles, and writes connection request messages for you. You review the messages, copy them into LinkedIn, and track the results.

---

## Part 2: What You Need

You need accounts on four services. All of them have free tiers that are more than enough to get started.

| Service | What It Does | Signup URL | Free Tier |
|---------|-------------|------------|-----------|
| **Supabase** | Database (stores podcasts, guests, messages) | [supabase.com](https://supabase.com) | 500MB database, unlimited API calls |
| **Anthropic** | AI for guest extraction + message drafting | [console.anthropic.com](https://console.anthropic.com) | Pay-as-you-go, ~$0.01 per call with Haiku |
| **Exa** | Search engine for finding LinkedIn profiles | [dashboard.exa.ai](https://dashboard.exa.ai) | 1,000 searches/month free |
| **YouTube API** | (Optional) For tracking YouTube-based podcasts | [Google Cloud Console](https://console.cloud.google.com) | 10,000 units/day free |

You also need the **Bun** JavaScript runtime installed on your machine.

**Estimated costs:**

- Startup: $0 (all free tiers)
- Ongoing: $5-15/month in API usage depending on volume
- The biggest cost is Anthropic API calls (~$0.01 each). Monitoring 20 podcasts with ~5 new episodes per week costs roughly $2-5/month.

---

## Part 3: Installation

### Step 1: Install Bun

```bash
# macOS / Linux
curl -fsSL https://bun.sh/install | bash

# Verify
bun --version
```

### Step 2: Clone the Repo

```bash
git clone https://github.com/Chase-Aldridge/podcast-outreach-cli.git
cd podcast-outreach-cli
```

### Step 3: Install Dependencies

```bash
bun install
```

### Step 4: Create Your .env File

Copy the example and fill in your API keys:

```bash
cp .env.example .env
```

Edit `.env` with your actual keys:

```
PODCAST_OUTREACH_SUPABASE_URL=https://your-project-ref.supabase.co
PODCAST_OUTREACH_SUPABASE_KEY=your-supabase-anon-key
ANTHROPIC_API_KEY=sk-ant-your-key-here
EXA_API_KEY=your-exa-api-key
YOUTUBE_API_KEY=your-youtube-api-key  # Optional
```

Where to find each key:

- **Supabase**: Project Settings > API > Project URL and `anon` key
- **Anthropic**: console.anthropic.com > API Keys
- **Exa**: dashboard.exa.ai > API Keys
- **YouTube**: Google Cloud Console > APIs & Services > Credentials (enable YouTube Data API v3 first)

### Step 5: Set Up the Database

See Part 4 below for full Supabase setup.

### Step 6: Create CLI Symlink (Optional)

This lets you run `podcast-outreach` from anywhere:

```bash
bun link
```

Or add an alias to your shell profile:

```bash
echo 'alias podcast-outreach="bun run /path/to/podcast-outreach-cli/src/index.ts"' >> ~/.bashrc
source ~/.bashrc
```

### Step 7: Verify

```bash
podcast-outreach --help
```

You should see the list of available commands.

---

## Part 4: Database Setup

### Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and sign in
2. Click "New Project"
3. Choose a name (e.g., "podcast-outreach")
4. Set a database password (you won't need this directly, but save it)
5. Select a region close to you
6. Click "Create new project" and wait ~2 minutes

### Run the Migration

1. In your Supabase dashboard, click **SQL Editor** in the left sidebar
2. Click "New query"
3. Open the file `src/db/migrate.sql` from this repo and copy its entire contents
4. Paste into the SQL Editor and click "Run"

You should see "Success. No rows returned" for each statement.

### What the Tables Do

| Table | Purpose |
|-------|---------|
| `po_podcasts` | Podcasts you are tracking (name, URL, RSS feed, niche) |
| `po_episodes` | Episodes detected from feeds |
| `po_guests` | Guest names extracted from episode titles/descriptions |
| `po_outreach` | Drafted messages and their send/acceptance status |
| `po_discovery_queue` | Auto-discovered podcasts waiting for your approval |
| `po_config` | System settings (niches, thresholds, message templates) |

### Get Your API Keys

In the Supabase dashboard:

1. Go to **Settings** (gear icon) > **API**
2. Copy the **Project URL** (this is `PODCAST_OUTREACH_SUPABASE_URL`)
3. Copy the **anon public** key (this is `PODCAST_OUTREACH_SUPABASE_KEY`)

Add both to your `.env` file.

---

## Part 5: How It Works

### Architecture

The CLI is built with TypeScript and runs on the Bun runtime. It uses Commander.js for command parsing and has a modular structure:

```
src/
  index.ts              # CLI entry point, registers all commands
  clients/
    claude.ts           # Claude API wrapper (Haiku model for cost)
    rss.ts              # RSS feed parser with auto-discovery
    supabase.ts         # Database client with all CRUD operations
    youtube.ts          # YouTube API client for channel/video data
  commands/
    podcast.ts          # Add, list, discover, approve, pause podcasts
    monitor.ts          # Fetch new episodes + extract guests
    enrich.ts           # Find LinkedIn profiles via Exa search
    draft.ts            # Generate personalized messages via Claude
    queue.ts            # View outreach message queue
    send.ts             # Mark messages as sent/accepted/replied
    stats.ts            # Pipeline statistics dashboard
    guests.ts           # List extracted guests with status
  lib/
    guest-extractor.ts  # Claude-powered guest name extraction
    linkedin-finder.ts  # Exa-powered LinkedIn profile search with scoring
    message-drafter.ts  # Claude-powered connection message generation
    discovery.ts        # Exa-powered podcast discovery
    rate-limiter.ts     # Simple rate limiter for API calls
  utils/
    config.ts           # Environment variable management
    output.ts           # CLI output formatting (colors, tables)
  db/
    migrate.sql         # Database schema
```

### The AI Pipeline

**Guest Extraction** uses Claude Haiku to analyze episode titles and descriptions. It first tries regex pattern matching for obvious formats like "Interview with Jane Smith" or "ft. John Doe". For ambiguous titles, it sends the full title + description to Claude for analysis. Each guest gets a confidence score (0-100).

**LinkedIn Search** uses Exa's search API with a custom scoring algorithm. It searches for the guest's name + company on `site:linkedin.com/in` and scores results based on name match (40 points), company match (30 points), and role match (30 points). Only profiles scoring 40+ are accepted.

**Message Drafting** uses Claude Haiku with a strict system prompt that enforces the 300-character LinkedIn connection request limit. The prompt focuses on congratulating the guest, referencing the specific episode, and positioning you as a peer. No pitching allowed.

---

## Part 6: Finding Target Podcasts

The best podcasts to monitor share these traits:

- **Under 5,000 subscribers.** Guests are accessible and appreciate engagement.
- **Interview/guest format.** Solo shows with no guests are useless for this.
- **Regular publishing.** At least 1-2 episodes per month.
- **In your niche.** The guests should be people you actually want to connect with.

### Auto-Discovery

The `discover` command uses Exa to search for podcasts in your niche:

```bash
podcast-outreach podcast discover --niche "cybersecurity"
podcast-outreach podcast discover --niche "SaaS founders" --max 30
```

This adds results to a discovery queue. Review and approve them:

```bash
podcast-outreach podcast approve          # List pending
podcast-outreach podcast approve <id>     # Approve one
podcast-outreach podcast reject <id>      # Reject one
```

### Manual Methods

Sometimes the best podcasts are found manually:

- **Apple Podcasts:** Search your niche, look at "You Might Also Like" sections
- **YouTube:** Search "[your niche] podcast interview" and filter by upload date
- **Podcast directories:** Podchaser, Listen Notes, and Rephonic let you search by category and size
- **Your feed:** If you already listen to niche podcasts, start there

### Finding RSS Feed URLs

Most podcast hosting platforms have predictable RSS URL patterns:

- **Buzzsprout:** `https://feeds.buzzsprout.com/PODCAST_ID.rss`
- **Libsyn:** `https://SHOWNAME.libsyn.com/rss`
- **Anchor/Spotify:** Often in the page source or "Share" options
- **Any website:** The CLI will try to auto-detect RSS feeds from the page HTML

If you have a YouTube channel URL, the CLI handles it natively. No RSS feed needed.

---

## Part 7: Running the Pipeline

Here is the full workflow from adding a podcast to sending a connection request.

### 1. Add a Podcast

```bash
# YouTube podcast
podcast-outreach podcast add "https://youtube.com/@SomePodcast" --niche "AI/Automation"

# RSS feed
podcast-outreach podcast add "https://feeds.buzzsprout.com/12345.rss" --niche "SaaS"
```

The CLI auto-detects the platform, pulls the podcast name, and starts tracking it.

### 2. Monitor for New Episodes

```bash
podcast-outreach monitor         # Check podcasts due for a check
podcast-outreach monitor --force # Check all active podcasts now
```

This fetches new episodes and runs AI guest extraction on each one. You will see output like:

```
i The SaaS Show: 3 new episodes
! Failed to extract guest from "Weekly Roundup #42": Solo episode
i Extracted: Jane Smith (CTO at TechCorp, confidence: 92%)
i Extracted: Bob Johnson (Founder at StartupXYZ, confidence: 85%)
```

### 3. View Extracted Guests

```bash
podcast-outreach guests              # All guests
podcast-outreach guests --unenriched # Only those without LinkedIn profiles
```

### 4. Find LinkedIn Profiles

```bash
podcast-outreach enrich --all        # Process all pending guests
podcast-outreach enrich <guest-id>   # Process a specific guest
```

The enrichment step searches Exa for each guest's LinkedIn profile and scores the match quality.

### 5. Draft Connection Messages

```bash
podcast-outreach draft --all         # Draft for all undrafted guests
podcast-outreach draft <guest-id>    # Draft for a specific guest
```

Each message is under 300 characters and references the specific podcast episode.

### 6. Review the Queue

```bash
podcast-outreach queue               # View drafted messages
podcast-outreach queue --status sent # View sent messages
```

The queue shows each message with the guest's name, company, podcast, episode, LinkedIn URL, and the drafted message. Copy the message and LinkedIn URL.

### 7. Send on LinkedIn

This part is manual (intentionally). Open LinkedIn, go to the guest's profile, click "Connect", select "Add a note", paste the message, and send.

Then mark it as sent:

```bash
podcast-outreach send <outreach-id>
```

### 8. Track Results

When someone accepts your connection:

```bash
podcast-outreach send <outreach-id> --accepted
```

When they reply to your message:

```bash
podcast-outreach send <outreach-id> --replied
```

To skip a guest:

```bash
podcast-outreach send <outreach-id> --skip -n "Wrong person"
```

---

## Part 8: Automation

Once you have podcasts added, the monitoring step is the only thing that needs to run regularly. Everything else is on-demand.

### Linux/Mac Cron Job

Run monitoring every 6 hours:

```bash
crontab -e
```

Add this line (adjust the path to where you cloned the repo):

```
0 */6 * * * cd /path/to/podcast-outreach-cli && bun run src/index.ts monitor >> /tmp/podcast-outreach.log 2>&1
```

### What the Cycle Looks Like

Every 6 hours, the monitor command:

1. Checks which podcasts are due (based on their `check_interval_hours` setting)
2. Fetches new episodes from RSS feeds or YouTube
3. Runs AI guest extraction on new episodes
4. Skips episodes that look like solo content (news roundups, Q&A, etc.)

You then periodically run the enrichment and drafting steps when you are ready to send:

```bash
podcast-outreach enrich --all && podcast-outreach draft --all
podcast-outreach queue
```

A good rhythm: monitor runs automatically, and you sit down once or twice a week to enrich, draft, review, and send.

---

## Part 9: Crafting the Perfect Message

LinkedIn connection requests have a **300 character limit**. That is not a lot. Every word must count.

### The Formula

1. **Congratulate** them on the specific episode
2. **Reference** one topic or insight from the episode title
3. **Position** yourself as a peer or fellow enthusiast in the space

### Example Messages

> Hi Sarah, congrats on your episode on The Growth Show about scaling remote teams. Your take on async communication really resonated. Always great to connect with fellow remote-work advocates.

> Hi Mike, just listened to your conversation on the DevOps Podcast about CI/CD pipelines. Great insights on reducing deployment friction. Would love to connect as a fellow platform engineer.

> Hi Lisa, caught your appearance on the AI Builders Podcast. Your approach to prompt engineering for enterprise use cases was really practical. Excited to connect.

### What NOT to Do

- **Do not pitch.** No "I help companies like yours..." messages. That is a sales pitch disguised as a connection request.
- **Do not ask for a meeting.** You have not earned that yet. Connect first, build rapport, then explore.
- **Do not be vague.** "Great episode!" with no specifics is forgettable. Reference the actual podcast and topic.
- **Do not use generic templates.** The whole point of this tool is specificity. If your message could apply to anyone, rewrite it.

The AI drafts good messages, but always review before sending. Tweak anything that feels robotic.

---

## Part 10: Tracking Results

### Pipeline Statistics

```bash
podcast-outreach stats
```

This shows a full dashboard:

```
Podcast Outreach Pipeline
--------------------------------------------------

  Podcasts
    Active:            12 / 15

  Episodes
    Total found:       247

  Guests
    Total extracted:   89
    LinkedIn found:    52 (58%)
    Pending:           14
    Not found:         23

  Outreach
    Total:             48
    Drafted:           6
    Sent:              30
    Accepted:          14 (47% of sent)
    Replied:           5 (17% of sent)
```

### What to Expect

- **Connection acceptance rate:** 30-50% is typical for this approach. Much higher than cold outreach.
- **Reply rate:** 10-20% of accepted connections will reply to your initial note or a follow-up.
- **LinkedIn profile match rate:** Exa finds LinkedIn profiles for about 60-70% of guests. Well-known guests and those with unique names have higher match rates.

### After They Connect

Once someone accepts your connection:

1. **Wait 1-2 days.** Do not message them immediately.
2. **Engage with their content.** Like or comment on a recent post.
3. **Send a follow-up message** that continues the conversation naturally. Reference the episode again or ask a thoughtful question about their work.
4. **Build the relationship** before ever discussing business.

The goal is a warm network of relevant professionals. Business opportunities come naturally from genuine connections.

---

## Appendix A: Cost Breakdown

| Service | Free Tier | Cost Per Unit | Estimated Monthly (20 podcasts) |
|---------|-----------|--------------|--------------------------------|
| Supabase | 500MB database, unlimited API | $0 up to limits | $0 |
| Anthropic (Claude Haiku) | Pay-as-you-go | ~$0.01/call | $2-5 (guest extraction + drafting) |
| Exa | 1,000 searches/month | ~$0.005/search after free | $0-3 (LinkedIn search) |
| YouTube API | 10,000 units/day | Free up to quota | $0 |
| **Total** | | | **$2-8/month** |

Costs scale linearly with the number of podcasts you track and episodes processed. 50 podcasts might cost $10-20/month.

---

## Appendix B: Troubleshooting

### "Missing PODCAST_OUTREACH_SUPABASE_URL"

Your `.env` file is not being loaded. Check:

- The `.env` file exists in the project root directory
- Variable names match exactly (case-sensitive)
- No extra spaces around the `=` sign

### "Exa API error 429"

You hit the rate limit. The CLI has built-in rate limiting (1.2s between requests), but if you are processing many guests at once, you may need to wait. Try again in a few minutes, or reduce the batch size with `--limit`.

### "YouTube API error 403"

Your YouTube API key is missing or the YouTube Data API v3 is not enabled. Go to Google Cloud Console > APIs & Services > Library, search for "YouTube Data API v3", and enable it.

### "No JSON in Claude response"

Occasionally Claude returns a response that does not parse cleanly. This is rare with Haiku but can happen. Re-run the command. The episode will be retried on the next monitor cycle.

### RSS Feed Not Found

Not all podcasts expose their RSS feeds publicly. Try:

- Look for an RSS icon on the podcast's website
- Check the page source for `<link rel="alternate" type="application/rss+xml">`
- Search Google for `"podcast name" RSS feed`
- Use a podcast directory like Podchaser which lists RSS feeds

### Guest Extraction Low Confidence

If guests are being extracted with low confidence scores (under 50), the episode titles may not follow standard naming conventions. You can:

- Check the extracted guest list: `podcast-outreach guests`
- The system requires a confidence score of 30+ to create a guest entry
- Solo episodes, news roundups, and Q&A episodes are automatically filtered out

### Duplicate Guests

The system does not deduplicate guests across podcasts. If the same person appears on multiple podcasts, they will appear as separate entries. Check the queue before sending to avoid sending multiple connection requests to the same person.

---

## License

MIT License. Use it, modify it, share it.
