// Shared by the manual picker and the server. No network requests.
export const media = {
  zoom: "Zoom",
  meet: "Google Meet",
  teams: "Microsoft Teams",
  manual: "Video call",
} as const;

export function participantPlatform(value: string) {
  if (!value || value.length > 4096 || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const domain = (name: string) => url.hostname === name || url.hostname.endsWith("." + name);
    if (
      (domain("zoom.us") || domain("zoom.com")) &&
      /^\/(j\/\d{9,11}|my\/[\w.-]+)\/?$/.test(url.pathname) &&
      !Array.from(url.searchParams.keys()).some((key) => key.toLowerCase() === "zak")
    )
      return "zoom";
    if (url.hostname === "meet.google.com" && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/.test(url.pathname))
      return "meet";
    if (
      (domain("teams.microsoft.com") || domain("teams.live.com")) &&
      /^\/(l\/meetup-join|meet)\/.+/.test(url.pathname)
    )
      return "teams";
  } catch {
    return null;
  }
  return null;
}

export function validJoiningLink(value: string, medium: string) {
  const platform = participantPlatform(value);
  return !!platform && (media[platform] === medium || medium === media.manual);
}
