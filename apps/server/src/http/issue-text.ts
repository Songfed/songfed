import { t } from "@app/i18n/node";
import type { z } from "zod";

type Issue = z.core.$ZodIssue;

/** What to tell a person about a value that a schema refused. */
export function issueText(issue: Issue): string {
  // The contract names its own texts; the rest are zod's English defaults.
  if (/^errors\.\w+$/.test(issue.message)) {
    return t(issue.message as "errors.required");
  }

  switch (issue.code) {
    case "too_small":
      return tooSmall(issue.origin, Number(issue.minimum));
    case "too_big":
      return tooBig(issue.origin, Number(issue.maximum));
    case "invalid_type":
      return issue.input === undefined ? t("errors.required") : t("errors.badValue");
    case "invalid_format":
      return issue.format === "url" ? t("errors.badLink") : t("errors.badValue");
    default:
      return t("errors.badValue");
  }
}

function tooSmall(origin: string, minimum: number) {
  if (origin !== "string") {
    return t("errors.tooSmall", { limit: minimum });
  }

  return minimum === 1 ? t("errors.required") : t("errors.tooShort", { count: minimum });
}

function tooBig(origin: string, maximum: number) {
  if (origin === "string") {
    return t("errors.tooLong", { count: maximum });
  }

  if (origin === "array") {
    return t("errors.tooMany", { count: maximum });
  }

  return t("errors.tooBig", { limit: maximum });
}
