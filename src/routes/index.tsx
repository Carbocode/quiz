import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    materia: typeof search.materia === "string" ? search.materia : undefined,
    vista: typeof search.vista === "string" ? search.vista : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.vista === "importa") throw redirect({ to: "/importazioni", replace: true });
    if (!search.materia) throw redirect({ to: "/materie", replace: true });
    const params = { materia: search.materia };
    if (search.vista === "progressi")
      throw redirect({ to: "/materie/$materia/tentativi", params, replace: true });
    if (search.vista === "configura")
      throw redirect({ to: "/materie/$materia/configurazione", params, replace: true });
    throw redirect({ to: "/materie/$materia", params, replace: true });
  },
});
