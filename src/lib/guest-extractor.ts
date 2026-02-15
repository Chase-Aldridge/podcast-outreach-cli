import { claudeJson } from '../clients/claude.js';

export interface ExtractedGuest {
  guest_name: string | null;
  company: string | null;
  role: string | null;
  confidence_score: number;
  extracted_from: 'title' | 'description';
}

const SYSTEM_PROMPT = `You are a podcast guest extraction engine. Given an episode title and description, determine if the episode features a guest. Extract the guest's name, company, and role.

Rules:
- If the episode clearly names a guest (e.g., "with John Smith", "featuring Jane Doe", "Guest: Bob"), extract with high confidence (80-100).
- If the title/description strongly implies a guest through quotes, interview format, or "we talk to...", use medium confidence (50-79).
- If it's ambiguous, use low confidence (30-49).
- If it appears to be a solo episode, news roundup, or host-only content, set confidence to 0 and guest_name to null.
- Extract company and role from the description if available, otherwise set to null.

Respond with ONLY a JSON object (no markdown, no explanation):
{"guest_name": "string or null", "company": "string or null", "role": "string or null", "confidence_score": 0-100, "extracted_from": "title or description"}`;

/**
 * Extract guest information from episode title + description using Claude.
 */
export async function extractGuest(title: string, description: string): Promise<ExtractedGuest> {
  // Quick pattern check first - skip obvious solo episodes
  const soloPatterns = [
    /\b(solo|monologue|news roundup|quick update|q&a|mailbag|recap)\b/i,
    /^(episode \d+|ep\.?\s*\d+)\s*$/i,
  ];
  for (const pattern of soloPatterns) {
    if (pattern.test(title)) {
      return { guest_name: null, company: null, role: null, confidence_score: 0, extracted_from: 'title' };
    }
  }

  // Quick pattern check - high confidence extraction from title
  const guestPatterns = [
    /(?:with|featuring|ft\.?|guest:?)\s+(.+?)(?:\s*[-|,]\s*|$)/i,
    /(?:interview|conversation)\s+(?:with\s+)?(.+?)(?:\s*[-|,]\s*|$)/i,
  ];

  for (const pattern of guestPatterns) {
    const match = title.match(pattern);
    if (match) {
      const name = match[1].trim().replace(/\s*\(.*\)/, '').trim();
      // Sanity check: name should be 2-4 words, not too long
      if (name.split(/\s+/).length <= 5 && name.length < 60) {
        // Still use Claude for company/role extraction
        const result = await claudeJson<ExtractedGuest>(SYSTEM_PROMPT, `Title: ${title}\nDescription: ${description}`);
        if (!['title', 'description', 'transcript'].includes(result.extracted_from)) {
          result.extracted_from = 'title';
        }
        return { ...result, confidence_score: Math.max(result.confidence_score, 80) };
      }
    }
  }

  // Full Claude extraction
  const result = await claudeJson<ExtractedGuest>(SYSTEM_PROMPT, `Title: ${title}\nDescription: ${description}`);
  // Normalize extracted_from to valid enum value
  if (!['title', 'description', 'transcript'].includes(result.extracted_from)) {
    result.extracted_from = 'title';
  }
  return result;
}
