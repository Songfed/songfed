import { t, type TextKey } from "@app/i18n";
import { Fragment, type ReactNode } from "react";

type Wrap = (inside: ReactNode) => ReactNode;

/** Marks where a value goes. These characters never appear in real text. */
const mark = (name: string) => `\uE000${name}\uE001`;

/**
 * A text with links or styled names inside, kept as one sentence so that each
 * language can order it its own way: `"<rules>Read the rules</rules>, {{name}}"`.
 * `tags` draws the parts between tags and `values` fills the braces.
 */
export function Rich({
  text,
  values = {},
  tags = {},
  count,
}: {
  text: TextKey;
  values?: Record<string, ReactNode>;
  tags?: Record<string, Wrap>;
  count?: number;
}) {
  const marks = Object.fromEntries(Object.keys(values).map((name) => [name, mark(name)]));

  return draw(t(text, count === undefined ? marks : { ...marks, count }), values, tags);
}

function draw(
  text: string,
  values: Record<string, ReactNode>,
  tags: Record<string, Wrap>,
): ReactNode {
  return text.split(/(<(\w+)>.*?<\/\2>)/s).map((part, i) => {
    // The pattern gives plain text, a tagged part and the tag's name, over and over.
    if (i % 3 === 2) {
      return null;
    }

    if (i % 3 === 0) {
      return <Fragment key={i}>{fill(part, values)}</Fragment>;
    }

    const [, tag = "", inside = ""] = /^<(\w+)>(.*)<\/\1>$/s.exec(part) ?? [];
    const content = draw(inside, values, tags);

    return <Fragment key={i}>{tags[tag]?.(content) ?? content}</Fragment>;
  });
}

const fill = (text: string, values: Record<string, ReactNode>) =>
  text
    .split(/\uE000(\w+)\uE001/)
    .map((part, i) => <Fragment key={i}>{i % 2 ? values[part] : part}</Fragment>);
