import { notFound } from "next/navigation";
import { simulations } from "@/lib/services/appointments/test-boundary";
import { BookingJourney } from "@/components/appointments/BookingJourney";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Video appointment",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function AppointmentPage() {
  if (!simulations()) notFound();
  return (
    <div className="min-h-screen portal-scope">
      <div aria-hidden className="portal-ambient" />
      <main className="max-w-6xl mx-auto px-4 py-6">
        <BookingJourney />
      </main>
    </div>
  );
}
