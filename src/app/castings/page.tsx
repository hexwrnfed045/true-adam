import type { Metadata } from "next";
import { ProgramPage } from "@/components/program-page";
import { programSections } from "@/data/program";

export const metadata: Metadata = {
  title: "Кастинги | Runway Models",
  description: programSections.castings.description,
};

export default function CastingsPage() {
  return <ProgramPage section="castings" />;
}
