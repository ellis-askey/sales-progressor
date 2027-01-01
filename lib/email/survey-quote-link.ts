// The existing buyer quick action and the reviewed assistant action
// share the same subject and plain text. Only TSP inserts the private URL.
export function surveyQuoteMessage(propertyAddress: string, firstName: string, link: string, agentName: string | null | undefined) {
  const subject = `Get a survey quote for ${propertyAddress}`;
  const text = `Hi ${firstName},

Most buyers arrange a survey before exchange. It's worth getting quotes from a couple of firms so you can compare.

We've put together a short form: pick the type of survey, pick from surveyors that cover your area, and they'll come back to you with a quote directly.

Get started here:
${link}

If you'd rather sort this yourself, no problem. Just wanted to make it easy.

${agentName ?? "Your agent"}
`;
  return { subject, text };
}
