import { Check, Copy } from "@phosphor-icons/react";
import { useRef } from "react";

import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { t } from "~/lib/i18n";
import { useRoot } from "~/lib/session";
import { useCopied } from "~/lib/use-copied";

/** The code that someone puts on their own page, so that its link here gets a check mark. */
export function LinkBackCode({ path }: { path: string }) {
  const origin = useRoot()?.origin ?? "";
  const field = useRef<HTMLInputElement>(null);
  const { copied, copy } = useCopied(field);
  const code = `<a rel="me" href="${origin}${path}">${t("settings.links.codeText")}</a>`;

  return (
    <Field label={t("settings.links.verify")} hint={t("settings.links.verifyHint")}>
      {(p) => (
        <div className="copy-row">
          <input
            {...p}
            ref={field}
            className="embed-code"
            type="text"
            readOnly
            spellCheck={false}
            value={code}
            onFocus={(e) => e.target.select()}
          />
          <Button icon={copied ? <Check /> : <Copy />} onClick={() => void copy(code)}>
            <span aria-live="polite">{copied ? t("embed.copied") : t("embed.copy")}</span>
          </Button>
        </div>
      )}
    </Field>
  );
}
