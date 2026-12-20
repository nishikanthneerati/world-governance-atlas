import type { Metadata } from "next";
import { ChemistryView } from "@/components/chemistry/chemistry-view";

export const metadata: Metadata = { title: "Chemistry" };

export default function ChemistryPage() {
  return <ChemistryView />;
}
