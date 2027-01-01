import brand from "@app/brand";
import { Link } from "react-router";

import { Rich } from "~/components/ui/rich";
import type { EditablePolicy } from "~/lib/api/client";
import { useInstance } from "~/lib/session";

const textFor = ({ kind, updatedAt }: EditablePolicy) => {
  if (kind === "terms") {
    return updatedAt ? "policy.published" : "policy.draft";
  }

  return updatedAt ? "policy.own" : "policy.standard";
};

/** Says what visitors see right now. */
export function PolicyState({ policy }: { policy: EditablePolicy }) {
  const { name } = useInstance()!;

  return (
    <p className="prose-links">
      <Rich
        text={textFor(policy)}
        values={{ site: name, software: brand.name }}
        tags={{ page: (label) => <Link to={`/${policy.kind}`}>{label}</Link> }}
      />
    </p>
  );
}
