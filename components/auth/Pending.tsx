import { Clock } from "@phosphor-icons/react/dist/ssr";
import { AuthFrame } from "./AuthFrame";
import { SignOutLink } from "@/app/signup/pending/SignOutLink";

export function Pending({ agency, email, preview }: { agency: string; email: string; preview?: boolean }) {
  return (
    <AuthFrame title="Waiting for approval" preview={preview}>
      <div className="auth-stack auth-note">
        <Clock size={36} color="#ef6443" style={{ margin: "auto" }} />
        <p>
          Your request to join <strong>{agency}</strong> is with their administrator.
        </p>
        <p>
          We’ll email <strong>{email}</strong> when it’s approved.
        </p>
        {preview ? <span>Sign out</span> : <SignOutLink />}
      </div>
    </AuthFrame>
  );
}
