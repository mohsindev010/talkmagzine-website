import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/lib/cms/auth";
import { safeNext, sessionConfig } from "@/lib/cms/session";
import { LoginForm } from "./LoginForm";
import "../admin.css";

export const metadata: Metadata = { title: "Sign in · TalkTrend CMS", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;
  const target = safeNext(typeof next === "string" ? next : null);
  if (await isSignedIn()) redirect(target);
  return (
    <div className="cms cms-login">
      <LoginForm next={target} configured={!!sessionConfig()} />
    </div>
  );
}
