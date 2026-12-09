import { staffEmail, type ContactPerson } from "./contact";

/** Служебные почты владельцев из OWNER_ADMINS. Старые записи с никами пропускаются. */
export function parseOwnerContacts(raw: string | undefined): Set<string> {
  const contacts = new Set<string>();
  for (const item of (raw ?? "").split(",")) {
    const email = staffEmail({ email: item });
    if (email) contacts.add(email);
  }
  return contacts;
}

export function isOwner(person: ContactPerson, owners = parseOwnerContacts(process.env.OWNER_ADMINS)): boolean {
  const email = staffEmail(person);
  return email !== null && owners.has(email);
}
