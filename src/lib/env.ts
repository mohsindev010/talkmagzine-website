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
