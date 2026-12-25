import { useState } from "react";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button } from "@/components/arc/button/button";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { cleanPhone, formatUKPhone } from "@/lib/utils/address";
export const field = {
  density: "standard",
  size: "app",
  fullWidth: true,
} as const;
export function ContactFields({
  name,
  phone,
  email,
  setName,
  setPhone,
  setEmail,
  handler = false,
}: {
  name: string;
  phone: string;
  email: string;
  setName: (v: string) => void;
  setPhone: (v: string) => void;
  setEmail: (v: string) => void;
  handler?: boolean;
}) {
  return (
    <>
      <LabelInput
        {...field}
        required
        type="text"
        label={handler ? "Case handler’s name" : "Contact name"}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() =>
          name.trim() && setName(titleCaseKeepAcronyms(name.trim()))
        }
      />
      <div className="partner-pair">
        <LabelInput
          {...field}
          required
          type="email"
          label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setEmail(email.trim().toLowerCase())}
        />
        <LabelInput
          {...field}
          required
          type="tel"
          label="Phone"
          maxLength={20}
          value={phone}
          onChange={(e) => setPhone(cleanPhone(e.target.value))}
          onBlur={() => phone.trim() && setPhone(formatUKPhone(phone))}
        />
      </div>
    </>
  );
}
export function Fee({
  value,
  set,
}: {
  value: number | null;
  set: (n: number | null) => void;
}) {
  const [amount, change] = useState(value === null ? "" : String(value / 100));
  return (
    <LabelInput
      {...field}
      type="text"
      inputMode="decimal"
      label="Referral fee (£), optional"
      value={amount}
      onChange={(e) => {
        const v = e.target.value.replace(/[£,]/g, "");
        if (/^\d{0,7}(?:\.\d{0,2})?$/.test(v) && v !== ".") {
          change(v);
          set(v ? Math.round(Number(v) * 100) : null);
        }
      }}
    />
  );
}
export function Actions({
  error,
  label,
  cancel,
  busy,
  disabled,
}: {
  error: string;
  label: string;
  cancel?: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="partner-actions">
        {cancel && (
          <Button type="button" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={busy || disabled}
        >
          {label}
        </Button>
      </div>
    </>
  );
}
