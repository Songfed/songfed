import nodemailer from "nodemailer";
import type { Logger } from "pino";

import type { Config } from "./config.ts";

export type Mail = { to: string; subject: string; text: string };
export type Mailer = { enabled: boolean; send(mail: Mail): Promise<void> };

export function createMailer(
  config: Config,
  log: Logger,
  serverName: () => Promise<string>,
): Mailer {
  if (!config.SMTP_URL) {
    return {
      enabled: false,
      // Development only: production logs must not hold sign-in links.
      send: async (mail) => {
        if (config.NODE_ENV === "development") {
          log.info({ mail }, "email not sent, SMTP_URL is not set");
        }
      },
    };
  }

  const transport = nodemailer.createTransport(config.SMTP_URL);
  const address = `noreply@${new URL(config.origin).hostname}`;

  return {
    enabled: true,
    send: async (mail) => {
      const from = config.MAIL_FROM ?? { name: await serverName(), address };

      await transport.sendMail({ from, ...mail });
    },
  };
}
