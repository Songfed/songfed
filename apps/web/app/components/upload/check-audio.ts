import type { Instance } from "~/lib/api/client";
import { bytes } from "~/lib/format";
import { t } from "~/lib/i18n";

/** `accepted` is a MIME type, a group such as "audio/*", or a file ending such as ".flac". */
function matches(file: File, accepted: string) {
  if (accepted.startsWith(".")) {
    return file.name.toLowerCase().endsWith(accepted);
  }

  if (accepted.endsWith("/*")) {
    return file.type.startsWith(accepted.slice(0, -1));
  }

  return file.type === accepted;
}

/** Why this file can't be uploaded, or null when it is worth trying. */
export function audioProblem(file: File, limits: Instance["limits"]): string | null {
  const known = limits.audioTypes.some((type) => matches(file, type));

  // Some systems report no type at all; the server checks the content anyway.
  if (!known && file.type && !file.type.startsWith("audio/")) {
    return t("upload.notAudio", { file: file.name });
  }

  if (file.size > limits.audioBytes) {
    return t("upload.tooLarge", {
      file: file.name,
      size: bytes(file.size),
      limit: bytes(limits.audioBytes),
    });
  }

  if (!file.size) {
    return t("upload.empty", { file: file.name });
  }

  return null;
}
