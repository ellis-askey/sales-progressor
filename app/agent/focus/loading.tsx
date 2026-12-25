import { RailPageSkeleton } from "@/components/loading/PageSkeletons";

// The account may be opening a first look. Wait for real content before showing cards.
export default function Loading() {
  return <RailPageSkeleton title="Client care" />;
}
