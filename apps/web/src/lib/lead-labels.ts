import type { LeadStatus } from "@leadbuddy/db";

export const LEAD_TAB_LABELS: Record<LeadStatus, string> = {
  new: "Нови",
  contacted: "Контактирани",
  ordered: "Нарачале",
  lost: "Изгубени",
};

export const EMPTY_LEADS: Record<LeadStatus, string> = {
  new: "Нема нови купувачи.",
  contacted: "Нема контактирани купувачи.",
  ordered: "Сѐ уште никој не нарачал.",
  lost: "Нема изгубени купувачи.",
};

/** One lead can have the status, so the word is in singular. */
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Нов",
  contacted: "Контактиран",
  ordered: "Нарачал",
  lost: "Изгубен",
};
