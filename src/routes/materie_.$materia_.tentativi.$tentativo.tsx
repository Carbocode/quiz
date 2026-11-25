import { createFileRoute } from "@tanstack/react-router";
import { AttemptPage } from "@/components/workspace";

export const Route = createFileRoute("/materie_/$materia_/tentativi/$tentativo")({
  validateSearch: (search: Record<string, unknown>): { domanda?: number } => {
    const position = Number(search.domanda);
    return { domanda: Number.isSafeInteger(position) && position > 0 ? position : undefined };
  },
  component: Attempt,
});

function Attempt() {
  return <AttemptPage {...Route.useParams()} domanda={Route.useSearch().domanda} />;
}
