/** Drafts store IDs. Resolve names and fee terms from the current, permitted client list. */
export function restoreDraftAgencies<T extends { agencyId: string }, A extends { id: string }>(
  rows: T[],
  clients: A[],
) {
  const active = new Map(clients.map((client) => [client.id, client]));
  return rows.flatMap((row) => {
    const agency = active.get(row.agencyId);
    return agency ? [{ ...row, agency }] : [];
  });
}
