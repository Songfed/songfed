import { api } from "./api/client";
import { player } from "./player/store";
import { resetSocial } from "./social";

export async function signOut() {
  await api.logout();
  player.reset();
  resetSocial();
  // A full load drops every cached loader result that belonged to this account.
  location.assign("/");
}
