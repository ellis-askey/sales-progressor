import { Button, type ButtonProps } from "@/components/arc/button/button";

export function AccountPrimaryButton({ className, ...props }: Omit<ButtonProps, "variant">) {
  return <Button {...props} variant="primary" className={["agent-btn-color-primary", className].filter(Boolean).join(" ")} />;
}