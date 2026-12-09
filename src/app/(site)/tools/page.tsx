import { ToolPage, toolMetadata } from "@/components/editorial/ToolPage";
import type { ToolId } from "@/components/editorial/Toolkit";

// Keeps its WordPress address. The page title comes from the CMS page at this path.
export const dynamic = "force-dynamic";

export const generateMetadata = () => toolMetadata("/tools/");

const TOOLS: readonly ToolId[] = ["words", "age", "worth"];

/** ?tool=words|age|worth opens that tool in the toolkit (the canonical address stays /tools/). */
export default async function ToolsPage({ searchParams }: PageProps<"/tools">) {
  const tool = (await searchParams).tool;
  const open = TOOLS.find((t) => t === tool);
  return <ToolPage path="/tools/" open={open} />;
}
