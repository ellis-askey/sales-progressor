"use client";

import { CaretDown, User } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { ContactAvatar } from "./Avatar";
import { Popover, PopoverMenuItem } from "./Popover";

export type PersonPickerOption = {
  id: string;
  name: string;
  image?: string | null;
  jobTitle?: string | null;
  role?: string;
};

const roleTitles: Record<string, string> = {
  sales_progressor: "Sales progressor",
  admin: "Administrator",
  superadmin: "Super administrator",
  director: "Director",
  negotiator: "Negotiator",
};

function PersonAvatar({ person }: { person: PersonPickerOption }) {
  return <ContactAvatar contact={{ name: person.name }} image={person.image} size={24} />;
}

export function PersonPicker({ people, value, onChange, disabled }: {
  people: readonly PersonPickerOption[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const current = people.find((person) => person.id === value);
  return (
    <Popover width={300} focusFirstOnKeyboardOpen restoreTriggerFocus menuArrowNavigation
      trigger={(open) => (
        <Button type="button" size="sm" variant="secondary" aria-haspopup="menu"
          aria-expanded={open} aria-label={current ? `Assign to: ${current.name}` : "Choose assignee"}
          disabled={disabled || !people.length}>
          {current ? <PersonAvatar person={current} /> : <User size={15} aria-hidden />}
          <span style={{ maxInlineSize: "min(12rem, 36vw)", overflow: "hidden", textOverflow: "ellipsis" }}>{current?.name ?? "Choose assignee"}</span>
          <CaretDown size={13} aria-hidden />
        </Button>
      )}>
      {(close) => people.map((person) => (
        <PopoverMenuItem key={person.id} icon={<PersonAvatar person={person} />}
          description={person.jobTitle?.trim() || (person.role && roleTitles[person.role])}
          checked={value === person.id} onClick={() => { onChange(person.id); close(); }}>
          {person.name}
        </PopoverMenuItem>
      ))}
    </Popover>
  );
}
