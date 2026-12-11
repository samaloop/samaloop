import "server-only";
import { contactFields, type CoachChanges, type LocalizedText } from "./model";

const limits = { name: 150, profession: 250, awards: 5000, awards_en: 5000 } as const;
const singleOptions = ["gender", "age", "hour", "year", "client"] as const;
const multipleOptions = { specialities: 3, methods: 1, clientTypes: 100, prices: 100 } as const;

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_COACH_PROFILE");
  return value as Record<string, unknown>;
};

const string = (value: unknown, max: number) => {
  if (typeof value !== "string" || value.length > max || /\x00/.test(value)) throw new Error("INVALID_COACH_PROFILE");
  return value.trim().replace(/\r\n?/g, "\n");
};

export function parseCoachChanges(value: unknown): CoachChanges {
  const input = record(value);
  const result: CoachChanges = {};
  if (Object.hasOwn(input, "campaignActive")) {
    if (typeof input.campaignActive !== "boolean") throw new Error("INVALID_COACH_PROFILE");
    result.campaignActive = input.campaignActive;
  }
  for (const field of Object.keys(limits) as (keyof typeof limits)[]) {
    if (Object.hasOwn(input, field)) result[field] = string(input[field], limits[field]);
  }
  if (result.name !== undefined && result.name.length < 2) throw new Error("INVALID_COACH_PROFILE");

  for (const field of singleOptions) {
    if (Object.hasOwn(input, field)) {
      const option = string(input[field], 250);
      result[field] = option || null;
    }
  }
  for (const field of Object.keys(multipleOptions) as (keyof typeof multipleOptions)[]) {
    if (!Object.hasOwn(input, field)) continue;
    const selection = input[field];
    if (!Array.isArray(selection) || selection.length > multipleOptions[field]) {
      throw new Error(field === "specialities" ? "TOO_MANY_SPECIALITIES" : "INVALID_COACH_PROFILE");
    }
    const ids = selection.map(value => string(value, 250));
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error("INVALID_COACH_PROFILE");
    result[field] = ids;
  }
  if (Object.hasOwn(input, "contact")) {
    const contact = record(input.contact);
    const changes: CoachChanges["contact"] = {};
    for (const field of contactFields) {
      if (!Object.hasOwn(contact, field)) continue;
      const value = string(contact[field], field === "phone" ? 30 : 500);
      if (value && field === "phone" && !/^\+?[\d.() -]+$/.test(value)) throw new Error("INVALID_COACH_PROFILE");
      if (value && field !== "phone") {
        const url = new URL(value);
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("INVALID_COACH_PROFILE");
      }
      changes[field] = value;
    }
    if (Object.keys(changes).length) result.contact = changes;
  }
  if (Object.hasOwn(input, "description")) {
    const description = record(input.description);
    const changes: LocalizedText = {};
    for (const locale of ["id", "en"] as const) {
      if (Object.hasOwn(description, locale)) changes[locale] = string(description[locale], 10000);
    }
    if (Object.keys(changes).length) result.description = changes;
  }
  return result;
}
