export const COACH_SESSION_KEY = "/api/auth/session";
export type WebSession = { user: { id: string; email?: string; displayName?: string | null; kind: "coach" | "public" } | null };

export async function fetchWebSession(url: string): Promise<WebSession> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable");
  return response.json();
}
export type LocalizedText = { id?: string; en?: string };

export function isMissingCampaignColumn(error: { code: string; message: string } | null) {
  return error?.code === "42703" && /\bcampaign_active\b/.test(error.message);
}

export const coachCategories = {
  gender: "genders", age: "ages", hour: "hours", year: "years", client: "clients",
  specialities: "specialities", methods: "methods", clientTypes: "client_types", prices: "prices",
} as const;

export const contactFields = ["phone", "linkedin", "instagram", "tiktok", "facebook", "linktree"] as const;
export type ContactField = typeof contactFields[number];
export type CategoryField = keyof typeof coachCategories;
export type CoachOption = { id: string; name: LocalizedText | string | null };
export type CoachOptions = Record<CategoryField, CoachOption[]>;

export type CoachProfile = {
  name: string; profession: string; photo: string; email: string;
  campaignActive: boolean | null;
  gender: string; age: string; hour: string; year: string; client: string;
  contact: Record<ContactField, string>;
  specialities: string[]; methods: string[]; clientTypes: string[]; prices: string[];
  awards: string; awards_en: string; description: LocalizedText;
};

export type CoachChanges = Partial<Omit<CoachProfile, "email" | "contact" | "gender" | "age" | "hour" | "year" | "client" | "campaignActive">> &
  Partial<Record<"gender" | "age" | "hour" | "year" | "client", string | null>> & {
  campaignActive?: boolean;
  contact?: Partial<CoachProfile["contact"]>;
};

export const validCoachEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
