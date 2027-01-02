// Party and whole-file pauses apply alongside the recipient's own settings.
export function clientMailPaused(file: {
  clientEmailsPaused: boolean;
  vendorEmailsPaused: boolean;
  purchaserEmailsPaused: boolean;
}, role: string) {
  return file.clientEmailsPaused || (role === "vendor" && file.vendorEmailsPaused) ||
    (role === "purchaser" && file.purchaserEmailsPaused);
}
