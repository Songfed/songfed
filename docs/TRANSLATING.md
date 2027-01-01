# Translating

Every text of the app, its error messages and its emails is in one file per language:
`packages/i18n/locales/<code>.json`. English (`en.json`) is the source. There are no other
languages yet.

## Add a language

1. Copy `packages/i18n/locales/en.json` to a file named after the
   [language code](https://en.wikipedia.org/wiki/IETF_language_tag), such as `hy.json` or `pt-BR.json`.
2. Translate the values, never the keys. Leave a text empty (`""`) if you are not sure: the app shows
   the English one until someone fills it in.
3. Run `pnpm --filter @app/i18n test`. It reports texts that don't exist and lost braces or tags.
4. Build and start the app. That's all: the language is now in Settings and in Server settings, and
   people whose browser asks for it get it by themselves.

The format is [i18next JSON](https://www.i18next.com/misc/json-format), so Weblate, Crowdin and other
translation tools can open these files.

The standard privacy policy and terms are longer, so they are separate files:
`apps/server/policies/privacy.<code>.md` and `terms.<code>.md`. Servers use the one in their main
language, or else the English one. Keep `{{name}}`, `{{domain}}` and `{{contact}}`.

### Rules for the texts

- Keep what is in double braces, `{{name}}`, and put it where your language needs it.
- Keep tags such as `<rules>...</rules>`. They become links. Translate what is between them.
- Texts that count something end in `_one` and `_other`. Use the
  [endings your language has](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html):
  Russian needs `_one`, `_few`, `_many` and `_other`, Japanese only `_other`.
- Dates, numbers and file sizes follow the language by themselves.

Track, artist and server names, genres and the names of Creative Commons licenses stay as they are.
The app does not mirror its layout for right-to-left languages yet.

## Which language someone sees

1. The one they picked in Settings, Language.
2. The first of their browser's languages that the app has.
3. The main language that an admin picked in Server settings, General.

Emails follow the same order.

## Texts in code

```tsx
import { t } from "~/lib/i18n"; // On the server: "@app/i18n/node"

t("nav.home");
t("counts.tracks", { count: 3 }); // "3 tracks"
<Rich text="settings.delete.keep" tags={{ tracks: (label) => <Link to="/">{label}</Link> }} />;
```

- Add the text to `en.json` and use its key. Unknown keys fail the type check, and `pnpm lint` finds
  texts that were written into components.
- Write whole sentences. Never build one from parts, because other languages order words differently.
- Call `t()` inside functions, never at the top of a file: the language differs per visitor.
- Messages of schemas in `packages/contract` are keys too: `text("errors.validEmail")`.

To check a change, build the app with a pretend language that accents and lengthens every text. What
still looks normal is not translatable yet:

```sh
pnpm --filter @app/i18n pseudo
pnpm build                              # then open the app and pick the pretend language in Settings
pnpm --filter @app/i18n pseudo --remove # and build again
```

`pnpm --filter @app/web test:languages` tests switching languages in the same way.
