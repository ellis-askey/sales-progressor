"use client";

import { ContactAvatar, type SaleIdentityRole } from "./Avatar";
import "./avatar-identity.css";
import { Tooltip } from "./Popover";

type Person = { name: string; role: string; image?: string | null; identityRole?: SaleIdentityRole; organisation?: string | null };

export function AvatarIdentity({ shimmer, people, size = 24, caption, neutral, responsive = false }: { shimmer?:boolean; people: Person[]; caption?: React.ReactNode; size?: number; neutral?: boolean; responsive?: boolean }) {
  if (!people.length) return null;
  return (
    <span className={responsive ? "role-avatar-disclosure role-avatar-responsive" : "role-avatar-disclosure"}>
      {responsive && <span className="role-avatar-direct">{people.map((person, index) => (
        <span key={index} className="role-avatar-direct-person">
          <ContactAvatar shimmer={shimmer} contact={{ name: person.name || "?" }} image={person.image} identityRole={person.identityRole ?? "other"} size={size} />
          <span><strong>{person.name || "Name unavailable"}</strong><small>{[person.role, person.organisation].filter(Boolean).join(", ")}</small></span>
        </span>
      ))}</span>}
      <span className={responsive ? "role-avatar-compact" : undefined}>
      <Tooltip neutral={neutral} placement="bottom-start" triggerLabel={people.length === 1 ? "About " + (people[0].name || "this person") : "View " + people.length + " people"}
        content={<ul className="role-avatar-list">{people.map((person, index) => (
          <li key={index}>
            <ContactAvatar shimmer={shimmer} contact={{ name: person.name || "?" }} image={person.image} identityRole={person.identityRole ?? "other"} size={32} />
            <span><strong>{person.name || "Name unavailable"}</strong><small>{[person.role, person.organisation].filter(Boolean).join(", ")}</small></span>
          </li>
        ))}</ul>}>
        <span className="role-avatar-stack">{people.slice(0, 3).map((person, index) => (
          <ContactAvatar shimmer={shimmer} key={index} contact={{ name: person.name || "?" }} image={person.image} identityRole={person.identityRole ?? "other"} size={size} />
        ))}{people.length > 3 && <small>+{people.length - 3}</small>}</span>{caption}
      </Tooltip>
      </span>
    </span>
  );
}
