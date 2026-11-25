import { createFileRoute } from "@tanstack/react-router";
import { ExamPage } from "@/components/workspace";

export const Route = createFileRoute("/materie_/$materia_/tentativi/")({ component: History });

function History() {
  return <ExamPage materia={Route.useParams().materia} view="storico" />;
}
