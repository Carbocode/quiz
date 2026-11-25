import { createFileRoute } from "@tanstack/react-router";
import { ExamPage } from "@/components/workspace";

export const Route = createFileRoute("/materie_/$materia_/configurazione")({ component: Config });

function Config() {
  return <ExamPage materia={Route.useParams().materia} view="configurazione" />;
}
