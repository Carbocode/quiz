import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "@/components/workspace";

export const Route = createFileRoute("/importazioni")({ component: ImportPage });
