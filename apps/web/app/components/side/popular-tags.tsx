import { SideBlock } from "~/components/lists/side-block";
import { Tag } from "~/components/ui/tag";
import { t } from "~/lib/i18n";

export function PopularTags({ tags }: { tags: string[] }) {
  if (!tags.length) {
    return null;
  }

  return (
    <SideBlock title={t("side.popularTags")}>
      <ul className="tag-list">
        {tags.map((tag) => (
          <li key={tag}>
            <Tag name={tag} />
          </li>
        ))}
      </ul>
    </SideBlock>
  );
}
