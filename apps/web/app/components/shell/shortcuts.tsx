import { Dialog } from "~/components/ui/dialog";
import { t, type TextKey } from "~/lib/i18n";
import { setSingleKeys, useShortcuts } from "~/lib/shortcuts";

const keys: [string[], TextKey][] = [
  [["Space"], "keys.toggle"],
  [["Shift", "→"], "keys.next"],
  [["Shift", "←"], "keys.previous"],
  [["→"], "keys.forward"],
  [["←"], "keys.back"],
  [["L"], "keys.like"],
  [["M"], "keys.mute"],
  [["J"], "keys.nextOnPage"],
  [["K"], "keys.previousOnPage"],
  [["?"], "keys.help"],
];

export function Shortcuts() {
  const { open, close, single } = useShortcuts();

  return (
    <Dialog open={open} onClose={close} title={t("nav.shortcuts")}>
      <dl className="keys">
        {keys.map(([combo, what]) => (
          <div key={what}>
            <dt>{t(what)}</dt>
            <dd>
              {combo.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <label className="check">
        <input type="checkbox" checked={single} onChange={(e) => setSingleKeys(e.target.checked)} />{" "}
        <span>
          {t("keys.letters")}
          <small>{t("keys.lettersHint")}</small>
        </span>
      </label>
    </Dialog>
  );
}
