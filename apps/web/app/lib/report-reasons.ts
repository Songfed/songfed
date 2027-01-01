import { t } from "~/lib/i18n";

/** Their names are texts, `report.reason.*`. */
export const reasons = ["copyright", "abuse", "spam", "illegal", "other"] as const;

/** Reports from other servers can have a reason of their own. */
export const reasonLabel = (value: string) => {
  const known = reasons.find((reason) => reason === value);

  return known ? t(`report.reason.${known}`) : value;
};
