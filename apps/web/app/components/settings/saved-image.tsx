import { type ComponentProps, useState } from "react";
import { useRevalidator } from "react-router";

import { ImagePicker } from "~/components/ui/image-picker";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

type Props = Omit<ComponentProps<typeof ImagePicker>, "onPick" | "onRemove"> & {
  save: (file: File) => Promise<unknown>;
  remove: () => Promise<unknown>;
};

/** An image that is saved as soon as it is chosen. If that fails, the old one comes back. */
export function SavedImage({ save, remove, ...picker }: Props) {
  const { revalidate } = useRevalidator();
  const [failures, setFailures] = useState(0);
  const run = async (work: Promise<unknown>, done: string) => {
    try {
      await work;
      await revalidate();
      toast(done);
    } catch (err) {
      setFailures((n) => n + 1);
      toastError(err);
    }
  };

  return (
    <ImagePicker
      key={failures}
      {...picker}
      onPick={(file) => file && void run(save(file), t("settings.saved"))}
      onRemove={() => void run(remove(), t("settings.removed"))}
    />
  );
}
