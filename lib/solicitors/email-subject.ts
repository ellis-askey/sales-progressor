// Shared solicitor-email subject line, so the Overview SolicitorSection and the
// file hero's "Key contacts" rail produce an IDENTICAL subject. Side-scoped: the
// clientNames passed are only that side's clients (never the whole sale).
export function solicitorEmailSubject(address: string, clientNames: string[]): string {
  if (clientNames.length === 0) return `Sale of ${address} - Sale Progression`;
  const joined =
    clientNames.length === 1
      ? clientNames[0]
      : clientNames.slice(0, -1).join(", ") + " & " + clientNames[clientNames.length - 1];
  return `Sale of ${address} - Clients: ${joined}`;
}
