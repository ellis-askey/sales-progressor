// Shared by the signed-in actions and their independently reviewed changes.
export function buyerPositionValues(input: {firstTimeBuyer?:boolean|null; additionalProperty?:boolean|null}) {
  return {
    ...(input.firstTimeBuyer !== undefined ? {clientFirstTimeBuyer:input.firstTimeBuyer} : {}),
    ...(input.additionalProperty !== undefined ? {clientAdditionalProperty:input.additionalProperty} : {}),
  };
}

export function associationValues(input: {name:string; contactName:string; email:string; phone:string}) {
  const name = input.name.trim();
  const contactName = input.contactName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address doesn't look right");
  return {
    housingAssociationName: name || null,
    housingAssociationContactName: contactName || null,
    housingAssociationEmail: email || null,
    housingAssociationPhone: phone || null,
  };
}
