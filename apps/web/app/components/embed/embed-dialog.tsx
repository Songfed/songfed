import { Check, Copy } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { Dialog } from "~/components/ui/dialog";
import { Field } from "~/components/ui/field";
import { embedCode, type Embeddable, embedPath } from "~/lib/embed";
import { t } from "~/lib/i18n";
import { useOneAtATime } from "~/lib/player/one-at-a-time";
import { type Theme, useRoot } from "~/lib/session";

/** Shows the player as other websites will, and the code that puts it there. */
export const EmbedDialog = ({
  what,
  open,
  onClose,
}: {
  what: Embeddable;
  open: boolean;
  onClose: () => void;
}) => (
  <Dialog open={open} onClose={onClose} title={t("embed.title")} wide>
    <EmbedForm what={what} />
  </Dialog>
);

function EmbedForm({ what }: { what: Embeddable }) {
  const origin = useRoot()?.origin ?? "";
  const [theme, setTheme] = useState<Theme>("system");
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLTextAreaElement>(null);
  // The preview has a player of its own.
  useOneAtATime();
  const text = embedCode(origin, what, theme);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      code.current?.select(); // Ready to copy by hand.
    }
  };

  return (
    <div className="stack">
      <iframe
        className="embed-preview"
        key={theme}
        title={t("embed.preview", { name: what.name })}
        src={embedPath(what, theme)}
        height={what.height}
      />
      <Field label={t("embed.theme")}>
        {(field) => (
          <select
            {...field}
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value as Theme);
              setCopied(false);
            }}
          >
            <option value="system">{t("embed.themeDevice")}</option>
            <option value="light">{t("nav.light")}</option>
            <option value="dark">{t("nav.dark")}</option>
          </select>
        )}
      </Field>
      <Field label={t("embed.code")} hint={t("embed.hint")}>
        {(field) => (
          <textarea
            {...field}
            ref={code}
            className="embed-code"
            rows={6}
            readOnly
            spellCheck={false}
            value={text}
            onFocus={(e) => e.target.select()}
          />
        )}
      </Field>
      <div className="dialog-actions">
        <Button variant="solid" icon={copied ? <Check /> : <Copy />} onClick={() => void copy()}>
          <span aria-live="polite">{copied ? t("embed.copied") : t("embed.copy")}</span>
        </Button>
      </div>
    </div>
  );
}
