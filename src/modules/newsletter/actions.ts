"use server";

import { subscribe, type SubscribeResult } from "./subscribe";

export type SubscribeState = SubscribeResult | { kind: "idle" };

export async function subscribeAction(_previous: SubscribeState, form: FormData): Promise<SubscribeState> {
  return subscribe(form.get("email"));
}
