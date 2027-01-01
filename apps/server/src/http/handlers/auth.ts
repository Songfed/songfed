import * as auth from "../../services/auth/index.ts";
import * as users from "../../services/users/index.ts";
import { type HandlersOf, HOUR } from "./types.ts";

export const authHandlers: HandlersOf<"auth"> = {
  register: async ({ app, body, ip, setSession }) => {
    app.limiter.take(`register:${ip}`, 20, HOUR);
    const { userId, token } = await auth.register(app, body);

    setSession(token);

    return users.getMe(app, userId);
  },
  login: async ({ app, body, ip, setSession }) => {
    app.limiter.take(`login:${ip}`, 50, 300);
    app.limiter.take(`login:${ip}:${body.login.toLowerCase()}`, 10, 300);
    const { userId, token } = await auth.login(app, body.login, body.password);

    setSession(token);

    return users.getMe(app, userId);
  },
  logout: async ({ app, token, setSession }) => {
    if (token) {
      await auth.logout(app, token);
    }

    setSession(null);
  },
  requestPasswordReset: ({ app, body, ip }) => {
    app.limiter.take(`reset:${ip}`, 10, HOUR);
    app.limiter.take(`reset:${body.email.toLowerCase()}`, 3, HOUR);

    return auth.requestPasswordReset(app, body.email);
  },
  confirmPasswordReset: ({ app, body, ip }) => {
    app.limiter.take(`token:${ip}`, 20, HOUR);

    return auth.confirmPasswordReset(app, body.token, body.password);
  },
  verifyEmail: ({ app, body, ip }) => {
    app.limiter.take(`token:${ip}`, 20, HOUR);

    return auth.verifyEmail(app, body.token);
  },
  resendVerification: ({ app, viewer }) => {
    app.limiter.take(`verify:${viewer.id}`, 3, HOUR);

    return auth.sendVerification(app, viewer.id);
  },
};
