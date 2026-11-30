// utils/matcher.js – Algorithmic matching for Lost & Found items

function calculateSimilarity(itemA, itemB) {
  // Only compare opposite types (lost vs found)
  if (itemA.type === itemB.type) return 0;

  let score = 0;

  // 1. Category match (35 pts)
  if (itemA.category && itemB.category && itemA.category.toLowerCase() === itemB.category.toLowerCase()) {
    score += 35;
  }

  // 2. Location match (20 pts)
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

  // 3. Keyword / text similarity in title & description (45 pts)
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
