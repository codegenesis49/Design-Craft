// Include the first two together. The caller has already filtered by access.
const foundations = [
  'r050-ta1-start-1', 'qr-design-tools', 'r050-ta1-start-3',
  'r050-ta1-start-4', 'r050-ta1-start-5', 'r050-ta1-start-6',
];

export function startDesignTools(ids: string[], available = ids): string[] {
  const eligible = new Set(available);
  if (ids.length < 2 || !foundations.slice(0, 2).every(id => eligible.has(id))) return ids;
  const first = foundations.filter(id => eligible.has(id));
  return [...first, ...ids.filter(id => !first.includes(id))].slice(0, ids.length);
}
