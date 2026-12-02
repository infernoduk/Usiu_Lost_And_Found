/**
 * Smart matching algorithm for lost & found items.
 *
 * When a user views an item, we scan all other items and score how likely
 * they are to be the same physical object. We only compare "lost" against
 * "found" (two lost reports can't be a match). Scores above 35 are shown
 * as suggestions.
 */

// Calculate a similarity score (0-100) between two items.
// Higher score = more likely they're the same item.
function calculateSimilarity(itemA, itemB) {
  // Only compare opposite types (a lost item against a found item)
  if (itemA.type === itemB.type) return 0;

  let score = 0;

  // 1. Category match (biggest single signal — a phone is a phone)
  if (itemA.category && itemB.category && itemA.category.toLowerCase() === itemB.category.toLowerCase()) {
    score += 35;
  }

  // 2. Location match — exact match is worth more, but if both mention
  //    the same campus building we still give partial credit.
  const locA = (itemA.location || '').toLowerCase();
  const locB = (itemB.location || '').toLowerCase();
  if (locA && locB) {
    if (locA === locB) {
      score += 20;
    } else {
      const buildings = [
        'chandaria', 'lillian', 'beam', 'science centre', 'shss', 'humanities',
        'wooden', 'freida brown', 'student center', 'library', 'administration',
        'auditorium', 'old lab', 'rstu', 'residence hall 1', 'residence hall 2'
      ];
      for (const b of buildings) {
        if (locA.includes(b) && locB.includes(b)) {
          score += 15;
          break;
        }
      }
    }
  }

  // 3. Keyword overlap in title + description.
  //    We strip out common stop words and short words, then see what
  //    fraction of the smaller keyword set appears in both items.
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'from', 'this', 'that', 'have', 'has', 'near',
    'after', 'room', 'area', 'floor', 'size', 'case', 'blue', 'black', 'white', 'found', 'lost'
  ]);

  const getKeywords = (text) => {
    return (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2 && !stopWords.has(w));
  };

  const wordsA = new Set([...getKeywords(itemA.title), ...getKeywords(itemA.description)]);
  const wordsB = new Set([...getKeywords(itemB.title), ...getKeywords(itemB.description)]);

  if (wordsA.size > 0 && wordsB.size > 0) {
    let intersection = 0;
    for (const w of wordsA) {
      if (wordsB.has(w)) intersection++;
    }
    const ratio = intersection / Math.min(wordsA.size, wordsB.size);
    score += Math.round(ratio * 45);
  }

  return Math.min(100, score);
}

// Find all items that could be a match for the target item.
// Returns an array of { item, score } sorted best-first.
function findMatches(targetItem, allItems) {
  const matches = [];
  for (const item of allItems) {
    if (item.id === targetItem.id) continue;
    const score = calculateSimilarity(targetItem, item);
    if (score >= 35) {
      matches.push({
        item,
        score
      });
    }
  }
  return matches.sort((a, b) => b.score - a.score);
}

module.exports = { calculateSimilarity, findMatches };
