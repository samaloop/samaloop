import { FiTag } from "react-icons/fi";

export default function CoachCampaignTag({ locale }: { locale: string }) {
  return (
    <span className="coach-campaign-tag">
      <FiTag aria-hidden="true" />
      {locale === "en" ? "Campaign Participant" : "Peserta Campaign"}
    </span>
  );
}
