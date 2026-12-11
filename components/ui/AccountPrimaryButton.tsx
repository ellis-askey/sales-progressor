import { Button, type ButtonProps } from "@/components/arc/button/button";

export function AccountPrimaryButton(props: Omit<ButtonProps, "variant">) {
  return <Button {...props} variant="accountPrimary" />;
}