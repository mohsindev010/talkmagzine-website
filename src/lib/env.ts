import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  SITE_URL: z.string().url().default("http://localhost:3000"),
  ALLOW_INDEXING: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  APP_SECRET: z.string().min(32, "APP_SECRET must be at least 32 characters"),
  // CMS sign-in (/admin/). When either is missing the CMS stays locked and says so.
  CMS_ADMIN_PASSWORD: z.string().min(12, "CMS_ADMIN_PASSWORD must be at least 12 characters").optional(),
  CMS_SESSION_SECRET: z.string().min(32, "CMS_SESSION_SECRET must be at least 32 characters").optional(),
  // Celebrity lookup for the age and net worth tools and site search. Server-side only.
  API_NINJAS_KEY: z.string().min(10).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = {
  ...parsed.data,
  SITE_URL: parsed.data.SITE_URL.replace(/\/+$/, ""),
};
