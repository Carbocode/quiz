import { createFileRoute } from "@tanstack/react-router";
import { SubjectsPage } from "@/components/workspace";

export const Route = createFileRoute("/materie/")({ component: SubjectsPage });
