import { getRequiredEnv } from '../utils/config.js';
import { RateLimiter } from './rate-limiter.js';

const limiter = new RateLimiter(1200); // 1.2s between requests (safe for Exa free tier)

interface ExaResult {
  url: string;
  title: string;
  score: number;
}

/**
 * Search Exa for a LinkedIn profile matching guest name + company.
 * Returns the best matching LinkedIn URL or null.
 */
export async function findLinkedIn(
  name: string,
  company: string | null,
  role: string | null,
): Promise<{ url: string; score: number } | null> {
  const apiKey = getRequiredEnv('EXA_API_KEY');
  await limiter.wait();

  // Build search query
  let query = `"${name}"`;
  if (company) query += ` "${company}"`;
  query += ' site:linkedin.com/in';

  const res = await fetch('https://api.exa.ai/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      query,
      numResults: 5,
      useAutoprompt: false,
      type: 'keyword',
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Exa API error ${res.status}: ${text}`);
  }

  const data = await res.json();
  const results: ExaResult[] = data.results || [];

  if (results.length === 0) return null;

  // Score each result
  const scored = results
    .filter(r => r.url.includes('linkedin.com/in/'))
    .map(r => {
      let score = 0;
      const titleLower = (r.title || '').toLowerCase();
      const urlLower = r.url.toLowerCase();

      // Name matching (40 points)
      const nameParts = name.toLowerCase().split(/\s+/);
      const nameMatches = nameParts.filter(part =>
        titleLower.includes(part) || urlLower.includes(part)
      ).length;
      score += Math.round((nameMatches / nameParts.length) * 40);

      // Company matching (30 points)
      if (company) {
        const companyLower = company.toLowerCase();
        if (titleLower.includes(companyLower)) score += 30;
        else {
          // Partial company match
          const companyWords = companyLower.split(/\s+/);
          const companyMatches = companyWords.filter(w => titleLower.includes(w)).length;
          score += Math.round((companyMatches / companyWords.length) * 20);
        }
      } else {
        // No company to match, give partial credit if name is strong
        score += 10;
      }

      // Role matching (30 points)
      if (role) {
        const roleLower = role.toLowerCase();
        if (titleLower.includes(roleLower)) score += 30;
        else {
          const roleWords = roleLower.split(/\s+/).filter(w => w.length > 3);
          const roleMatches = roleWords.filter(w => titleLower.includes(w)).length;
          if (roleWords.length > 0) {
            score += Math.round((roleMatches / roleWords.length) * 20);
          }
        }
      } else {
        score += 10;
      }

      return { url: r.url, score };
    })
    .sort((a, b) => b.score - a.score);

  // Accept if score > 60
  if (scored.length > 0 && scored[0].score >= 60) {
    return scored[0];
  }

  // Fallback: if name has a very strong match (all parts), accept with lower threshold
  if (scored.length > 0 && scored[0].score >= 40) {
    return scored[0];
  }

  return null;
}
