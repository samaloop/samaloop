import { AsYouType, getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/min";
import { normalizePhone } from "./profile";

export const phoneCountries = getCountries();

export type ProfilePhoneInput = {
  country: CountryCode | "";
  number: string;
};

export function phoneCountryCode(country: CountryCode) {
  return "+" + getCountryCallingCode(country);
}

export function parseProfilePhoneInput(value: string | null): ProfilePhoneInput {
  const number = value?.trim() ?? "";
  if (!number.startsWith("+")) return { country: "ID", number: number.replace(/^0/, "") };

  const international = normalizePhone(number);
  const parser = new AsYouType();
  parser.input(international);
  const code = parser.getCallingCode();
  const country = parser.getCountry() ?? phoneCountries.find(item => getCountryCallingCode(item) === code);
  if (!country || !code) return { country: "", number };
  return { country, number: international.slice(code.length + 1) };
}

export function formatProfilePhoneInput({ country, number }: ProfilePhoneInput) {
  const trimmed = number.trim();
  if (!trimmed || trimmed.startsWith("+") || !country) return trimmed;
  const national = country === "ID" ? trimmed.replace(/^0/, "") : trimmed;
  return phoneCountryCode(country) + national;
}
