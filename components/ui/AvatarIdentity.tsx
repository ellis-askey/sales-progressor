"use client";

import { ContactAvatar, type SaleIdentityRole } from "./Avatar";
import { Tooltip } from "./Popover";

type Person = { name: string; role: string; image?: string | null; identityRole?: SaleIdentityRole; organisation?: string | null };

export function AvatarIdentity({ people, size = 24, neutral }: { people: Person[]; size?: number; neutral?: boolean }) {
  if (!people.length) return null;
  return (
    <span className="role-avatar-disclosure">
      <Tooltip neutral={neutral} placement="bottom-start" triggerLabel={people.length === 1 ? "About " + (people[0].name || "this person") : "View " + people.length + " people"}
        content={<ul className="role-avatar-list">{people.map((person, index) => (
          <li key={index}>
            <ContactAvatar contact={{ name: person.name || "?" }} image={person.image} identityRole={person.identityRole ?? "other"} size={32} />
            <span><strong>{person.name || "Name unavailable"}</strong><small>{[person.role, person.organisation].filter(Boolean).join(", ")}</small></span>
          </li>
        ))}</ul>}>
        <span className="role-avatar-stack">{people.slice(0, 3).map((person, index) => (
          <ContactAvatar key={index} contact={{ name: person.name || "?" }} image={person.image} identityRole={person.identityRole ?? "other"} size={size} />
        ))}{people.length > 3 && <small>+{people.length - 3}</small>}</span>
      </Tooltip>
    </span>
  );
}
