"use server";

import { normalizePhone } from "@/lib/utils";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function markWelcomeSeenAction() {
  const session = await requireSession();
  await prisma.user.update({
    where: { id: session.user.id },
    data: { hasSeenAgentWelcome: true },
  });
}

// First-run welcome for an external progression-business owner (separate flag so
// it never collides with the agent welcome above). Fired on mount, so the modal
// shows exactly once.
export async function markProgressorWelcomeSeenAction() {
  const session = await requireSession();
  await prisma.user.update({
    where: { id: session.user.id },
    data: { hasSeenProgressorWelcome: true },
  });
}

// First-run Hub can fill a missing profile number, never replace one from another tab.
export async function addProfilePhone(input: string) {
  const {user} = await requireSession();
  if (user.viewAsOperatorId) return {error:"Exit impersonation before editing your profile."};
  if (typeof input !== "string" || input.length > 50 || !/^\+?[0-9 ().-]+$/.test(input.trim()) ||
      !/^\d{7,15}$/.test(input.replace(/\D/g, ""))) {
    return {error:"Check the number, including the area or country code."};
  }
  const result = await prisma.user.updateMany({
    where: {id:user.id, OR:[{phone:null},{phone:""}]},
    data: {phone:normalizePhone(input)}
  });
  revalidatePath("/agent/account/profile");
  if (!result.count) return {error:"A number is already saved. Refresh to see the latest details."};
  return {error:null};
}

export async function updateProfileAction(data: {
  name: string;
  email: string;
  phone: string;
  jobTitle?: string;
  directMobile?: string;
}) {
  const session = await requireSession();

  const name = data.name.trim();
  const email = data.email.trim().toLowerCase();
  const phone = data.phone.trim() || null;
  const jobTitle = data.jobTitle?.trim() || null;
  const directMobile = data.directMobile?.trim() || null;

  if (name.length < 2) throw new Error("Name is required");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Valid email required");

  await prisma.user.update({
    where: { id: session.user.id },
    data: { name, email, phone, jobTitle, directMobile },
  });

  // Revalidate the whole /agent layout, not just the profile page: the
  // top-bar/sidebar name is DB-sourced in the layout (via resolveAgentSession),
  // so a rename only shows in the chrome once the layout re-runs.
  revalidatePath("/agent", "layout");
}
