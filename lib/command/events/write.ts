// Preserve the existing import path for Command. The shared activity writer
// only uses the standard application database, never the Command database.
export { recordEvent, type EventInput } from "@/lib/services/record-event";
