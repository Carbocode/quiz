import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/materie_/$materia_/progressi")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/materie/$materia/tentativi", params, replace: true });
  },
});
