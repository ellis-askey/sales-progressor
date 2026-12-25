import { appleEnabled } from "@/lib/auth/apple";
import { WarmLoginForm } from "@/components/login/WarmLoginForm";
export default function LoginPreviewPage() {
  return <WarmLoginForm apple={appleEnabled} />;
}
