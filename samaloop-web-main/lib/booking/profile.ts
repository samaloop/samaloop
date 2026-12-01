export type PublicProfile = {
  nama_lengkap: string;
  nomor_telpon: string | null;
  jenis_kelamin: string | null;
  alamat_domisili: string | null;
  peran_saat_ini: string | null;
  organisasi_perusahaan: string | null;
};
export const PROFILE_FIELDS = "nama_lengkap,nomor_telpon,jenis_kelamin,alamat_domisili,peran_saat_ini,organisasi_perusahaan";
export const PROFILE_FIELD_LIMITS: Record<keyof PublicProfile, number> = {
  nama_lengkap: 150,
  nomor_telpon: 30,
  jenis_kelamin: 20,
  alamat_domisili: 500,
  peran_saat_ini: 100,
  organisasi_perusahaan: 150,
};
const internationalPhone = /^\+[1-9]\d{7,14}$/;

export function validProfilePhone(value: string | null) {
  return value !== null && internationalPhone.test(value);
}

export function normalizePhone(value: string) {
  let phone = value.replace(/[\s().-]/g, "");
  if (phone.startsWith("0")) phone = "+62" + phone.slice(1);
  else if (/^\d/.test(phone)) phone = "+" + phone;
  return phone;
}
export function missingProfileFields(profile: PublicProfile | null) {
  const missing: string[] = [];
  if (!profile?.nama_lengkap?.trim() || profile.nama_lengkap.trim().length < 2) missing.push("nama_lengkap");
  if (!validProfilePhone(profile?.nomor_telpon ?? null)) missing.push("nomor_telpon");
  if (!profile?.alamat_domisili?.trim()) missing.push("alamat_domisili");
  return missing;
}
