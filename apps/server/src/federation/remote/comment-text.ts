import { cleanHtml, htmlToText } from "../../lib/text.ts";

const BLANK = /^(?:\s|&nbsp;|<br ?\/?>)+/;

/** What is left of a paragraph that held only mentions, up to the start of the next one. */
const EMPTY_PARAGRAPH = /^<\/p>\s*<p>/;

const MENTION =
  /^(?:<span class="h-card"[^>]*>\s*)?<a [^>]*class="[^"]*mention[^"]*"[^>]*>.*?<\/a>(?:\s*<\/span>)?/s;

/** The link to a moment (`…#t=83`) that this software puts in front of a comment. */
const LINKED_TIME = /^<a [^>]*href="[^"]*#t=(\d{1,6})"[^>]*>[\d:]+<\/a>/;

/** A time that someone typed, such as `1:12`, `62:03` or `1:02:03`, and what separates it from the words. */
const TYPED_TIME = /^(?:(\d{1,2}):(?=\d\d:))?(\d{1,3}):([0-5]\d)(?![\w:.]*\d)(?:\s*[-–—:,](?=\s))?/;

/** `1:12 pm` is a time of day. "1:12 am I dreaming?" is not. */
const TIME_OF_DAY = /^\s*[ap]\.?m\b(?!\s+i\b)/i;

/**
 * Splits off what comes before a comment's own words: mentions, and the moment
 * in the track. This software sends that moment as a link. People on Mastodon
 * and elsewhere can type it at the start of their reply.
 */
export function readComment(html: string, trackDurationMs: number | null) {
  const source = html.trim();
  const open = source.startsWith("<p>") ? "<p>" : "";
  let rest = source.slice(open.length).replace(BLANK, "");
  for (let i = 0; i < 20 && MENTION.test(rest); i++) {
    rest = rest.replace(MENTION, "").replace(BLANK, "");
    if (open) rest = rest.replace(EMPTY_PARAGRAPH, "").replace(BLANK, "");
  }

  let timestampMs: number | null = null;
  const linked = LINKED_TIME.exec(rest);
  if (linked) {
    const ms = Number(linked[1]) * 1000;
    if (trackDurationMs === null || ms <= trackDurationMs) timestampMs = ms;
    rest = rest.slice(linked[0].length).replace(BLANK, "");
  } else {
    const typed = readTypedTime(rest);
    // A time past the end of the track was not meant as a moment in it.
    if (typed && trackDurationMs !== null && typed.ms <= trackDurationMs) {
      timestampMs = typed.ms;
      // Someone may write nothing but the time. Then it stays, so the comment isn't empty.
      if (htmlToText(cleanHtml(open + typed.words))) rest = typed.words;
    }
  }

  const clean = cleanHtml(open + rest);
  return { timestampMs, html: clean, text: htmlToText(clean).slice(0, 5000) };
}

function readTypedTime(html: string) {
  const match = TYPED_TIME.exec(html);
  if (!match) return null;
  const [found, hours = 0, minutes, seconds] = match;
  const after = html.slice(found.length);
  if (TIME_OF_DAY.test(after)) return null;
  const ms = (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000;
  return { ms, words: after.replace(BLANK, "") };
}
