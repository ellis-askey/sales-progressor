const links = /(?:https?:\/\/|www\.|\/(?:portal|respond|unsubscribe|pause|s|verify|invite|claim)\/)\S+/gi;
export const clean = (value: string) => value.replace(links, "[link kept in TSP]");
export const secure = /(?:\b(?:password|passcode|one.time code|verification code|sort code|account number|card number|security code)\b|(?:\d[ -]?){13,19}\b)/i;

// Only display plain activity copy. Never reproduce bearer links or
// credential/payment details in a summary or assistant discussion.
export function activityCopy(value: string) {
  const text = clean(value).replace(/\/(?:reset|confirm-action)[/?]\S+/gi, "[link kept in TSP]");
  return secure.test(text) ? "[private details kept in TSP]" : text;
}

export function safeActivityInput(value: string) {
  return activityCopy(value) === value && !/\[(?:private details|link) kept in TSP\]/i.test(value);
}
