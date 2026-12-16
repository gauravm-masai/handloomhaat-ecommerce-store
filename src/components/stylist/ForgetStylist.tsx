"use client";

import { useEffect } from "react";
import { forget } from "./memory";

/** A signed-out visit clears whatever conversation the tab was still holding. It shows nothing. */
export function ForgetStylist() {
  useEffect(() => forget(), []);
  return null;
}
