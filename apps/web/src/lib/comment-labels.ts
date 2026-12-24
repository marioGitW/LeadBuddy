import type { InboxTab, Intent } from "@leadbuddy/db";

export const INTENT_LABELS: Record<Intent, string> = {
  price: "Цена",
  availability: "Достапност",
  delivery: "Достава",
  order: "Нарачка",
  praise: "Пофалба",
  complaint: "Поплака",
  spam: "Спам",
  other: "Друго",
};

export const TAB_LABELS: Record<InboxTab, string> = {
  waiting: "Чекаат",
  replied: "Одговорени",
  hidden: "Скриени",
  ignored: "Игнорирани",
};

export const EMPTY_TAB: Record<InboxTab, string> = {
  waiting: "Нема коментари што чекаат.",
  replied: "Сѐ уште нема одговорени коментари.",
  hidden: "Нема скриени коментари.",
  ignored: "Нема игнорирани коментари.",
};

// Reasons are stored in English (TECH.md section 5.2). Some come from our code and are fixed,
// others are written by the model, so those are recognized by the words the prompt uses.
const REASONS: [RegExp, string][] = [
  [/^ai_limit$/, "Дневниот лимит на вештачката интелигенција е достигнат."],
  [/^ai_failed$/, "Вештачката интелигенција не успеа да го анализира коментарот."],
  [/^ai_not_configured$/, "Вештачката интелигенција не е вклучена."],
  [/complaint/, "Поплака, одговара човек."],
  [/never_auto/, "Тема на која секогаш одговара човек."],
  [/variant/, "Бараната варијанта ја нема меѓу производите."],
  [/product/, "Бараниот производ го нема меѓу производите."],
  [/city|delivery/, "Градот не е познат или го нема меѓу градовите за достава."],
  [/^reply has/, "Предлогот не ги помина проверките, па не е прикажан."],
];

/** Why a comment needs a human, in Macedonian. */
export function reasonText(reason: string | null): string {
  const known = REASONS.find(([pattern]) => pattern.test(reason?.toLowerCase() ?? ""));
  return known?.[1] ?? "Нема доволно податоци за сигурен одговор.";
}

/** Why a reply was not sent. Errors from Instagram are in English, so they are not shown. */
export function sendErrorText(error: string | null): string {
  if (error === "Instagram account is not connected") return "Instagram не е поврзан.";
  if (error === "queue is not available") return "Испраќањето не работеше.";
  return "Instagram не го прифати.";
}
