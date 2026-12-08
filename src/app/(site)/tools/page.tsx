import { ToolPage, toolMetadata } from "@/components/editorial/ToolPage";

// Keeps its WordPress address. The page title comes from the CMS page at this path.
export const dynamic = "force-dynamic";

export const generateMetadata = () => toolMetadata("/tools/");

export default function ToolsPage() {
  return <ToolPage path="/tools/" />;
}
