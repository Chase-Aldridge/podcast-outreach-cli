import { claudeText } from '../clients/claude.js';

interface DraftInput {
  guestName: string;
  company: string | null;
  role: string | null;
  episodeTitle: string;
  podcastName: string;
  niche: string | null;
}

const SYSTEM_PROMPT = `You are writing a LinkedIn connection request message. The goal is genuine networking, NOT sales.

Rules:
- MUST be under 300 characters (LinkedIn connection request limit). This is critical.
- Congratulate them on the specific podcast episode
- Reference one insight or topic from the episode title
- Position as a fellow niche enthusiast or professional
- NO pitch, NO ask, NO selling. Just genuine connection.
- Tone: warm, specific, concise
- Do NOT use quotes or special characters that might render oddly
- Do NOT start with "Hey" - use "Hi" instead
- Output ONLY the message text, nothing else`;

/**
 * Generate a personalized LinkedIn connection request message.
 */
export async function draftMessage(input: DraftInput): Promise<string> {
  const userPrompt = `Write a LinkedIn connection request message for:

Guest: ${input.guestName}${input.role ? `, ${input.role}` : ''}${input.company ? ` at ${input.company}` : ''}
Episode: "${input.episodeTitle}"
Podcast: ${input.podcastName}
Niche: ${input.niche || 'business/technology'}

Remember: UNDER 300 characters total.`;

  const message = await claudeText(SYSTEM_PROMPT, userPrompt);

  // Enforce character limit
  if (message.length > 300) {
    return message.slice(0, 297) + '...';
  }

  return message;
}
