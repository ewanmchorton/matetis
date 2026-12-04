import type { PersonType } from "./model/types";

export function numberedTypeName(type: PersonType): string {
  return `${type.number}. ${type.name}`;
}

export type { PersonType } from "./model/types";
export { getPersonType, getPersonTypeByCode, getPersonTypes } from "./api/person-type-api";
