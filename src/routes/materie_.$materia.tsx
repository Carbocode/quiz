import { createFileRoute } from "@tanstack/react-router";
import { ExamPage } from "@/components/workspace";

export const Route = createFileRoute("/materie_/$materia")({ component: Detail });

function Detail() {
  return <ExamPage materia={Route.useParams().materia} />;
}
