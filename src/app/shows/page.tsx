import type { Metadata } from "next";
import { ProgramPage } from "@/components/program-page";
import { programSections } from "@/data/program";

export const metadata: Metadata = {
  title: "Показы | Runway Models",
  description: programSections.shows.description,
};

export default function ShowsPage() {
  return <ProgramPage section="shows" />;
}
