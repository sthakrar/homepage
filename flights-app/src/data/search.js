// search.js - finds airports by code, city, name or country, ignoring
// accents and capitals.
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const buildIndex = (nodes) =>
  nodes.map((n) => ({
    node: n,
    code: plain(n.code), city: plain(n.city), name: plain(n.name), country: plain(n.country),
  }));

// Best match first. Nodes are already in order of connections, and sort()
// keeps that order among equals, so bigger airports come first.
export function searchAirports(index, text, limit = 7) {
  const q = plain(text.trim());
  if (!q) return [];
  const rank = (a) =>
    a.code === q ? 0
    : a.city.startsWith(q) ? 1
    : a.name.startsWith(q) ? 2
    : a.city.includes(q) || a.name.includes(q) ? 3
    : a.country.startsWith(q) ? 4
    : 9;
  return index
    .map((a) => ({ node: a.node, rank: rank(a) }))
    .filter((a) => a.rank < 9)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((a) => a.node);
}
