import "server-only";
import type { ChangeUserResult } from "@leadbuddy/db";
import { apiError } from "@/lib/api";

const INVALID = "Проверете ги означените полиња.";

/** The answer of the users API for every result except "saved". */
export function changeUserError(result: Exclude<ChangeUserResult, "saved">): Response {
  switch (result) {
    case "duplicate":
      return apiError(409, INVALID, { email: "Оваа е-пошта веќе се користи." });
    case "not_found":
      return apiError(404, "Корисникот не постои.");
    case "own_account":
      return apiError(409, "Не можете да ја смените својата улога или да се избришете себеси.");
    case "not_owner":
      return apiError(403, "Само сопственикот може да го направи ова.");
  }
}
