import { AsYouType, getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/min";
import metadata from "libphonenumber-js/metadata.min.json";
import { normalizePhone } from "./profile";

export const phoneCountries = getCountries();

export type ProfilePhoneInput = {
  country: CountryCode | "";
  number: string;
};

export function phoneCountryCode(country: CountryCode) {
  return "+" + getCountryCallingCode(country);
}

export function stripLeadingPhoneZeros(number: string) {
  return number.replace(/^(?:\s*0)+\s*/, "");
}

export function parseProfilePhoneInput(value: string | null, preferredCountry: ProfilePhoneInput["country"] = ""): ProfilePhoneInput {
  const number = value?.trim() ?? "";
  if (!number.startsWith("+")) return { country: "ID", number: stripLeadingPhoneZeros(number) };

  const international = normalizePhone(number);
  const parser = new AsYouType();
  parser.input(international);
  const code = parser.getCallingCode();
  if (!code) return { country: "", number };
  const countries = metadata.country_calling_codes[code];
  const country = parser.getCountry() ??
    (preferredCountry && countries?.includes(preferredCountry) ? preferredCountry : countries?.[0]);
  if (!country) return { country: "", number };
  const national = international.slice(code.length + 1);
  // Keep the full international value when the zero is a valid part of the number.
  if (national.startsWith("0")) {
    const parsed = parser.getNumber();
    if (parsed?.nationalNumber.startsWith("0") && parsed.isValid()) return { country: "", number: international };
  }
  return { country, number: stripLeadingPhoneZeros(national) };
}

export function formatProfilePhoneInput({ country, number }: ProfilePhoneInput) {
  const trimmed = number.trim();
  if (!trimmed || trimmed.startsWith("+") || !country) return trimmed;
  const national = stripLeadingPhoneZeros(trimmed);
  return national ? phoneCountryCode(country) + national : "";
}
