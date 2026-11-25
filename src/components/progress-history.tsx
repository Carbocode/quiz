import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDeleteAttempt } from "@/lib/use-delete-attempt";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Eye, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Message } from "@/components/message";
import { number } from "@/components/test-session";
import { questionCoverage, type Exam } from "@/lib/exam";
import { progress } from "@/lib/server";

type Row = Awaited<ReturnType<typeof progress>>[number];
const column = createColumnHelper<Row>();
const date = new Intl.DateTimeFormat("it", { dateStyle: "short", timeStyle: "short" });
const normalizedScore = (item: Row) => (item.score / item.maximum) * 100;

const SimulationChart = lazy(() =>
  import("./progress-charts").then((module) => ({ default: module.SimulationChart })),
);
const CategoryChart = lazy(() =>
  import("./progress-charts").then((module) => ({ default: module.CategoryChart })),
);

const CoverageChart = lazy(() =>
  import("./progress-charts").then((module) => ({ default: module.CoverageChart })),
);

function ChartPlaceholder() {
  return (
    <div className="min-h-60 rounded-lg bg-muted" role="status">
      <span className="sr-only">Caricamento grafico…</span>
    </div>
  );
}

const modeNames = {
  simulazione: "Simulazione",
  allenamento: "Allenamento",
  errori: "Ripasso errori",
};

function AttemptStatus({ passed }: { passed: Row["passed"] }) {
  if (passed === null) return null;
  return (
    <Badge variant={passed ? "success" : "destructive"}>
      {passed ? "Superato" : "Da ripassare"}
    </Badge>
  );
}

function ReviewLink({ attempt }: { attempt: Row }) {
  return (
    <Link
      to="/materie/$materia/tentativi/$tentativo"
      params={{ materia: attempt.examId, tentativo: attempt.id }}
      data-slot="button"
      className={buttonVariants({ variant: "outline", size: "lg" })}
      aria-label={`Rivedi tentativo del ${date.format(attempt.date)}`}
    >
      <Eye aria-hidden="true" /> Rivedi
    </Link>
  );
}

function HistoryActions({ attempt }: { attempt: Row }) {
  const [open, setOpen] = useState(false);
  const remove = useDeleteAttempt(attempt.examId, attempt.id);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <ReviewLink attempt={attempt} />
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!remove.isPending) {
            remove.reset();
            setOpen(next);
          }
        }}
      >
        <AlertDialogTrigger
          render={
            <Button
              size="icon-lg"
              variant="ghost"
              aria-label={`Elimina tentativo del ${date.format(attempt.date)}`}
              title="Elimina tentativo"
            />
          }
        >
          <Trash2 aria-hidden="true" />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare il tentativo?</AlertDialogTitle>
            <AlertDialogDescription>
              Il tentativo del {date.format(attempt.date)} e il suo risultato verranno rimossi
              definitivamente dallo storico e dai progressi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Message error={remove.error} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Annulla</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? "Eliminazione…" : "Elimina"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const columns = [
  column.accessor("date", {
    header: "Data",
    cell: (info) => date.format(info.getValue()),
  }),
  column.accessor("mode", { header: "Modalità", cell: (info) => modeNames[info.getValue()] }),
  column.accessor("score", {
    header: "Punti",
    cell: (info) =>
      `${number.format(info.getValue())} / ${number.format(info.row.original.maximum)}`,
  }),
  column.accessor("passed", {
    id: "passed",
    header: "Esito",
    cell: (info) => (info.getValue() === null ? "—" : <AttemptStatus passed={info.getValue()} />),
  }),
  column.display({
    id: "review",
    header: () => <span className="sr-only">Revisione</span>,
    cell: (info) => <HistoryActions attempt={info.row.original} />,
  }),
];

function useAttemptHistory(examId: string) {
  return useQuery({ queryKey: ["progress", examId], queryFn: () => progress({ data: examId }) });
}

export function AttemptHistory({ exam }: { exam: Exam }) {
  const history = useAttemptHistory(exam.id);
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: true }]);
  const data = useMemo(() => history.data ?? [], [history.data]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{exam.materia}</CardTitle>
        <CardDescription>
          {history.isPending
            ? "Caricamento storico"
            : `${data.length} ${data.length === 1 ? "tentativo completato" : "tentativi completati"}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid min-w-0 gap-4">
          <Message error={history.error} />
          {history.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              Caricamento…
            </p>
          )}
          {history.isSuccess && data.length === 0 && (
            <p className="text-sm text-muted-foreground">I tentativi completati appariranno qui.</p>
          )}
          {data.length > 0 && (
            <>
              <ul className="divide-y sm:hidden" aria-label="Tentativi completati">
                {table.getRowModel().rows.map(({ original: item }) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="grid min-w-0 gap-1">
                      <p className="font-medium">{modeNames[item.mode]}</p>
                      <time
                        dateTime={new Date(item.date).toISOString()}
                        className="text-sm text-muted-foreground"
                      >
                        {date.format(item.date)}
                      </time>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm tabular-nums">
                          {number.format(item.score)} / {number.format(item.maximum)} punti
                        </span>
                        <AttemptStatus passed={item.passed} />
                      </div>
                    </div>
                    <HistoryActions attempt={item} />
                  </li>
                ))}
              </ul>
              <div className="hidden min-w-0 sm:block">
                <Table>
                  <TableHeader>
                    {table.getHeaderGroups().map((group) => (
                      <TableRow key={group.id}>
                        {group.headers.map((header) => (
                          <TableHead
                            key={header.id}
                            aria-sort={
                              header.column.getIsSorted() === "asc"
                                ? "ascending"
                                : header.column.getIsSorted() === "desc"
                                  ? "descending"
                                  : "none"
                            }
                          >
                            {header.column.getCanSort() ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={header.column.getToggleSortingHandler()}
                              >
                                {flexRender(header.column.columnDef.header, header.getContext())}
                              </Button>
                            ) : (
                              flexRender(header.column.columnDef.header, header.getContext())
                            )}
                          </TableHead>
                        ))}
                      </TableRow>
                    ))}
                  </TableHeader>
                  <TableBody>
                    {table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      </CardContent>
      {table.getPageCount() > 1 && (
        <CardFooter>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex">
            <Button
              variant="outline"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              Precedente
            </Button>
            <Button
              variant="outline"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Successiva
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  );
}

export function ExamProgress({ exam }: { exam: Exam }) {
  const history = useAttemptHistory(exam.id);
  const data = useMemo(() => history.data ?? [], [history.data]);
  const simulations = useMemo(() => data.filter((item) => item.mode === "simulazione"), [data]);
  const scored = useMemo(() => simulations.filter((item) => item.maximum > 0), [simulations]);
  const latest = data[0];
  const responses = data.flatMap((item) => item.categories);
  const correct = responses.filter((item) => item.outcome === "Corrette").length;
  const coverage = questionCoverage(exam.domande, responses);
  const trend =
    scored.length > 1
      ? normalizedScore(scored[0]) - normalizedScore(scored[scored.length - 1])
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Progressi</CardTitle>
        {trend !== null && (
          <CardDescription>
            {trend > 0 ? "+" : ""}
            {number.format(trend)} punti percentuali dalla prima simulazione
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <div className="grid min-w-0 gap-5">
          <Message error={history.error} />
          {history.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              Caricamento…
            </p>
          )}
          {history.isSuccess && !latest && (
            <p className="text-sm text-muted-foreground">
              Completa un allenamento o una simulazione per vedere il tuo andamento.
            </p>
          )}
          {history.isSuccess && (
            <section className="grid min-w-0 gap-2 rounded-lg border p-3">
              <div>
                <h3 className="font-semibold">Copertura delle domande</h3>
                <p className="text-sm text-muted-foreground">
                  Ultima risposta data per domanda, nei tentativi completati.
                </p>
              </div>
              <Suspense fallback={<ChartPlaceholder />}>
                <CoverageChart counts={coverage} />
              </Suspense>
            </section>
          )}
          {latest && (
            <>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="progress-metric">
                  <dt>Completati</dt>
                  <dd>{data.length}</dd>
                </div>
                <div className="progress-metric">
                  <dt>Ultimo punteggio</dt>
                  <dd>
                    {number.format(latest.score)}
                    <span className="text-sm text-muted-foreground">
                      {" "}
                      / {number.format(latest.maximum)}
                    </span>
                  </dd>
                </div>
                {responses.length > 0 && (
                  <div className="progress-metric">
                    <dt>Risposte corrette</dt>
                    <dd>{number.format((correct / responses.length) * 100)}%</dd>
                  </div>
                )}
              </dl>
              {scored.length > 0 && (
                <Suspense fallback={<ChartPlaceholder />}>
                  <SimulationChart simulations={scored} metric="score" />
                </Suspense>
              )}
              <details className="rounded-lg border px-3">
                <summary className="cursor-pointer py-3 text-sm font-medium">
                  Dettaglio dei progressi
                </summary>
                <div className="grid min-w-0 gap-5 pb-3">
                  <section aria-label="Corrette per categoria">
                    <h3 className="mb-2 font-medium">Corrette per categoria</h3>
                    <ul className="divide-y text-sm">
                      {exam.categorie.map((category) => {
                        const entries = responses.filter((item) => item.id === category.id);
                        return (
                          <li className="flex justify-between gap-3 py-2" key={category.id}>
                            <span>{category.nome}</span>
                            <span className="shrink-0 tabular-nums">
                              {entries.filter((item) => item.outcome === "Corrette").length} /{" "}
                              {entries.length}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                  {simulations.length > 0 && (
                    <>
                      <Suspense fallback={<ChartPlaceholder />}>
                        <CategoryChart simulations={simulations} categories={exam.categorie} />
                      </Suspense>
                      <Suspense fallback={<ChartPlaceholder />}>
                        <SimulationChart simulations={simulations} metric="time" />
                      </Suspense>
                    </>
                  )}
                </div>
              </details>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
