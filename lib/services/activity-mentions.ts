// The same full-name token boundaries apply in the native composer and the
// approval service. Matching a name by itself never grants access to a file.
export const escapeMentionName = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function extractMentions(text: string, people: { id: string; name: string }[]): string[] {
  const ids = new Set<string>();
  for (const p of people) {
    if (new RegExp(`(^|\\s)@${escapeMentionName(p.name)}(?=$|[\\s.,!?;:])`).test(text)) ids.add(p.id);
  }
  return [...ids];
}
