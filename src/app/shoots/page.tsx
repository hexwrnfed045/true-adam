import type { Metadata } from "next";
import { ProgramPage } from "@/components/program-page";
import { programSections } from "@/data/program";

export const metadata: Metadata = {
  title: "Съёмки | Runway Models",
  description: programSections.shoots.description,
};

export default function ShootsPage() {
  return <ProgramPage section="shoots" />;
}
