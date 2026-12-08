"use server";

import { signIn, signOut, type LoginResult } from "@/lib/cms/auth";

export async function login(_prev: LoginResult, formData: FormData): Promise<LoginResult> {
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/admin/");
  return signIn(password, next);
}

export async function logout(): Promise<void> {
  await signOut();
}
