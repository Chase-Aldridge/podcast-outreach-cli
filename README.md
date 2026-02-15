# Podcast Guest Outreach CLI

An automated pipeline that monitors niche podcasts, extracts guest names using AI, finds their LinkedIn profiles, and drafts personalized connection request messages.

**[Read the full playbook](PODCAST-OUTREACH-PLAYBOOK.md)** for strategy, setup, and detailed usage.

## Quick Start

```bash
# 1. Install Bun (if not already)
curl -fsSL https://bun.sh/install | bash

# 2. Clone and install
git clone https://github.com/Chase-Aldridge/podcast-outreach-cli.git
cd podcast-outreach-cli
bun install

# 3. Configure
cp .env.example .env
# Edit .env with your API keys (Supabase, Anthropic, Exa)

# 4. Set up database
# Copy contents of src/db/migrate.sql into Supabase SQL Editor and run

# 5. Start using
bun run src/index.ts podcast add "https://youtube.com/@SomePodcast" --niche "AI"
bun run src/index.ts monitor --force
bun run src/index.ts enrich --all
bun run src/index.ts draft --all
bun run src/index.ts queue
```

## Commands

| Command | Description |
|---------|-------------|
| `podcast add <url>` | Add a podcast to track |
| `podcast list` | List tracked podcasts |
| `podcast discover` | Auto-discover niche podcasts |
| `monitor` | Check feeds and extract guests |
| `guests` | List extracted guests |
| `enrich --all` | Find LinkedIn profiles |
| `draft --all` | Generate personalized messages |
| `queue` | View outreach queue |
| `send <id>` | Mark outreach as sent |
| `stats` | Pipeline statistics |

## Tech Stack

- **Runtime:** [Bun](https://bun.sh)
- **Language:** TypeScript
- **Database:** [Supabase](https://supabase.com) (PostgreSQL)
- **AI:** [Claude Haiku](https://anthropic.com) (guest extraction + message drafting)
- **Search:** [Exa](https://exa.ai) (LinkedIn profile discovery)
- **CLI Framework:** [Commander.js](https://github.com/tj/commander.js)

## How It Works

```
Track Podcasts --> Monitor Feeds --> Extract Guests (AI)
                                          |
                                          v
                                   Find LinkedIn (Exa)
                                          |
                                          v
                                   Draft Messages (AI)
                                          |
                                          v
                                   Review & Send on LinkedIn
```

## License

MIT
