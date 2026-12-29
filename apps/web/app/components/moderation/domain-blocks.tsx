import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { api, type DomainBlock } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";
import { useForm } from "~/lib/use-form";

/** Servers this one does not talk to. Only admins can change the list. */
export function DomainBlocks({ blocks, isAdmin }: { blocks: DomainBlock[]; isAdmin: boolean }) {
  const { revalidate } = useRevalidator();
  const unblock = (domain: string) =>
    api.adminUnblockDomain({ params: { domain } }).then(revalidate).catch(toastError);
  return (
    <section>
      <h2>{t("moderation.servers.title")}</h2>
      {blocks.length ? (
        <ul className="blocks">
          {blocks.map((b) => (
            <li key={b.domain}>
              <b>{b.domain}</b>
              <span className="note">{b.reason}</span>
              {isAdmin && (
                <Button size="sm" onClick={() => unblock(b.domain)}>
                  {t("settings.unblock")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">{t("moderation.servers.none")}</p>
      )}
      {isAdmin && <BlockDomainForm />}
    </section>
  );
}

function BlockDomainForm() {
  const { revalidate } = useRevalidator();
  const { fields, error, busy, onSubmit } = useForm(async (f, form) => {
    await api.adminBlockDomain({
      params: { domain: f("domain").trim().toLowerCase() },
      body: { reason: f("reason") },
    });
    form.reset();
    await revalidate();
    toast(t("moderation.servers.done"));
  });
  return (
    <form className="stack" onSubmit={onSubmit}>
      <h3>{t("moderation.servers.add")}</h3>
      <div className="row-2">
        <Field label={t("moderation.servers.domain")} error={fields.domain}>
          {(p) => (
            <input
              {...p}
              name="domain"
              type="text"
              required
              placeholder="example.com"
              autoCapitalize="none"
              autoComplete="off"
            />
          )}
        </Field>
        <Field label={t("moderation.servers.reason")} hint={t("moderation.servers.reasonHint")}>
          {(p) => <input {...p} name="reason" type="text" maxLength={500} autoComplete="off" />}
        </Field>
      </div>
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" variant="danger" busy={busy}>
          {t("moderation.servers.act")}
        </Button>
      </div>
    </form>
  );
}
