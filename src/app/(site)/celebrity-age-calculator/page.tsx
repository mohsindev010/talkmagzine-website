import { ToolPage, toolMetadata } from "@/components/editorial/ToolPage";

// Keeps its WordPress address. The page title comes from the CMS page at this path.
export const dynamic = "force-dynamic";

export const generateMetadata = () => toolMetadata("/celebrity-age-calculator/");

export default function AgeCalculatorPage() {
  return <ToolPage path="/celebrity-age-calculator/" />;
}
