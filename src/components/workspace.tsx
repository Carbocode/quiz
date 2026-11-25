import { useDeleteAttempt } from "@/lib/use-delete-attempt";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import {
  BookOpen,
  History,
  ChevronLeft,
  FileUp,
  LogOut,
  Play,
  RotateCcw,
  Settings,
} from "lucide-react";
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
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Message } from "@/components/message";
import { listExams, readAttempt, saveExam, startExam } from "@/lib/server";
import { examSchema, hasAnswer, type Exam, type Mode } from "@/lib/exam";
import demo from "../esempio.json";
import { TestSession } from "@/components/test-session";
import { AttemptHistory, ExamProgress } from "@/components/progress-history";

type Destination =
  | { to: "/materie" | "/importazioni" }
  | {
      to: "/materie/$materia" | "/materie/$materia/tentativi" | "/materie/$materia/configurazione";
      params: { materia: string };
    };

function Page({
  title,
  back,
  action,
  timer,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  timer?: React.ReactNode;
  back?: { destination: Destination; label: string };
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="app-header">
        <div
          className="mx-auto grid min-h-15 max-w-4xl header-columns items-center gap-2 px-4 py-2 sm:px-6"
          data-timed={Boolean(timer)}
        >
          {timer && <div className="col-start-1">{timer}</div>}
          {back && (
            <Link
              {...back.destination}
              aria-label={back.label}
              title={back.label}
              className="header-back"
            >
              <ChevronLeft aria-hidden="true" />
            </Link>
          )}
          <h1
            className="col-start-2 line-clamp-2 min-w-0 text-center text-base leading-5 font-semibold wrap-break-word sm:text-xl"
            title={title}
          >
            {title}
          </h1>
          {action && <div className="col-start-3 justify-self-end">{action}</div>}
        </div>
      </header>
      <main className="mx-auto grid min-w-0 max-w-4xl gap-5 px-4 py-5 sm:px-6 sm:py-8">
        {children}
      </main>
    </>
  );
}

const backToList = { destination: { to: "/materie" }, label: "Torna alle materie" } as const;
const backToExam = (materia: string) =>
  ({
    destination: { to: "/materie/$materia", params: { materia } },
    label: "Torna alla materia",
  }) as const;

function useExams() {
  return useQuery({ queryKey: ["exams"], queryFn: () => listExams() });
}

export function ImportPage() {
  const navigate = useNavigate();
  return (
    <Page title="Importa esame" back={backToList}>
      <ExamEditor
        onClose={(id) => {
          if (id)
            void navigate({ to: "/materie/$materia", params: { materia: id }, replace: true });
          else void navigate({ to: "/materie" });
        }}
      />
    </Page>
  );
}

export function ExamPage({
  materia,
  view,
}: {
  materia: string;
  view?: "storico" | "configurazione";
}) {
  const subjects = useExams();
  const navigate = useNavigate();
  const exam = subjects.data?.find((item) => item.id === materia);
  const title =
    view === "storico"
      ? "Storico"
      : view === "configurazione"
        ? "Configura esame"
        : (exam?.materia ?? "Materia");
  const back = view ? backToExam(materia) : backToList;
  if (!exam)
    return (
      <Page title={title} back={back}>
        {subjects.isPending ? (
          <p role="status">Caricamento materia…</p>
        ) : (
          <Message error={subjects.error ?? "Materia non trovata."} />
        )}
      </Page>
    );
  if (view === "storico")
    return (
      <Page title={title} back={back}>
        <AttemptHistory exam={exam} />
      </Page>
    );
  if (view === "configurazione")
    return (
      <Page title={title} back={back}>
        <ExamEditor
          key={exam.id}
          exam={exam}
          onClose={(id) => {
            void navigate({
              to: "/materie/$materia",
              params: { materia: id ?? materia },
              replace: Boolean(id),
            });
          }}
        />
      </Page>
    );
  return <ExamWorkspace key={exam.id} exam={exam} />;
}

export function AttemptPage({
  materia,
  tentativo,
  domanda,
}: {
  materia: string;
  tentativo: string;
  domanda?: number;
}) {
  const subjects = useExams();
  const navigate = useNavigate();
  const attempt = useQuery({
    queryKey: ["tentativo", materia, tentativo],
    queryFn: () => readAttempt({ data: { examId: materia, id: tentativo } }),
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const exam = subjects.data?.find((item) => item.id === materia);
  const title =
    attempt.data?.mode === "simulazione"
      ? "Simulazione"
      : attempt.data?.mode === "allenamento"
        ? "Allenamento"
        : attempt.data?.mode === "errori"
          ? "Ripasso degli errori"
          : "Tentativo";
  if (!attempt.data || !exam)
    return (
      <Page title={title} back={backToExam(materia)}>
        {attempt.isPending || subjects.isPending ? (
          <p role="status">Caricamento tentativo…</p>
        ) : (
          <Message error={attempt.error ?? subjects.error ?? "Tentativo non trovato."} />
        )}
      </Page>
    );
  const { storedResult, mode } = attempt.data;
  return (
    <TestSession
      key={tentativo}
      exam={exam}
      attempt={attempt.data}
      storedResult={storedResult}
      initialPosition={Math.min((domanda ?? 1) - 1, attempt.data.questions.length - 1)}
      onPositionChange={(index) => {
        void navigate({
          to: "/materie/$materia/tentativi/$tentativo",
          params: { materia, tentativo },
          search: { domanda: index + 1 },
          replace: true,
          resetScroll: false,
        });
      }}
      onClose={() => {
        void navigate({
          to: storedResult ? "/materie/$materia/tentativi" : "/materie/$materia",
          params: { materia },
        });
      }}
      renderPage={(content, exit, timer) => (
        <Page
          title={exit ? title : "Risultato"}
          timer={timer}
          back={
            storedResult
              ? {
                  destination: { to: "/materie/$materia/tentativi", params: { materia } },
                  label: "Torna allo storico",
                }
              : undefined
          }
          action={
            exit && (
              <ExitAttempt
                {...exit}
                examId={materia}
                attemptId={tentativo}
                simulation={mode === "simulazione"}
                onDelete={() => {
                  void navigate({ to: "/materie/$materia", params: { materia }, replace: true });
                }}
              />
            )
          }
        >
          {content}
        </Page>
      )}
    />
  );
}

function ExitAttempt({
  onClick,
  disabled,
  simulation,
  examId,
  attemptId,
  onDelete,
}: {
  onClick: () => void;
  disabled: boolean;
  simulation: boolean;
  examId: string;
  attemptId: string;
  onDelete: () => void;
}) {
  const remove = useDeleteAttempt(examId, attemptId);
  const [open, setOpen] = useState(false);
  return (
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
            variant="destructive"
            aria-label="Esci"
            title="Esci"
            disabled={disabled}
          />
        }
      >
        <LogOut aria-hidden="true" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Uscire dal test?</AlertDialogTitle>
          <AlertDialogDescription>
            Puoi salvare le risposte e riprendere più tardi, oppure eliminare il tentativo
            definitivamente.
            {simulation && " Se salvi, il timer continua a scorrere."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Message error={remove.error} />
        <AlertDialogFooter>
          <div className="grid w-full gap-2">
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={() => {
                setOpen(false);
                onClick();
              }}
            >
              Salva ed esci
            </AlertDialogAction>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate(undefined, { onSuccess: onDelete })}
            >
              {remove.isPending ? "Eliminazione…" : "Elimina tentativo"}
            </AlertDialogAction>
            <AlertDialogCancel disabled={remove.isPending}>Continua il test</AlertDialogCancel>
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SubjectsPage() {
  const subjects = useExams();
  return (
    <Page title="Materie">
      <div className="flex justify-end">
        <WorkspaceLink destination={{ to: "/importazioni" }} variant="outline">
          <FileUp aria-hidden="true" /> Importa esame
        </WorkspaceLink>
      </div>
      {subjects.isPending && <p role="status">Caricamento materie…</p>}
      <Message error={subjects.error} />
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {subjects.data?.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <CardTitle>{item.materia}</CardTitle>
              <CardDescription>
                {item.domande.length} domande · {item.categorie.length} categorie
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <WorkspaceLink
                destination={{ to: "/materie/$materia", params: { materia: item.id } }}
              >
                Apri materia<span className="sr-only"> {item.materia}</span>
              </WorkspaceLink>
            </CardFooter>
          </Card>
        ))}
      </div>
    </Page>
  );
}

function WorkspaceLink({
  destination,
  children,
  variant = "default",
}: {
  destination: Destination;
  children: React.ReactNode;
  variant?: "default" | "outline" | "ghost";
}) {
  return (
    <Link {...destination} data-slot="button" className={buttonVariants({ variant, size: "lg" })}>
      {children}
    </Link>
  );
}

function ExamWorkspace({ exam }: { exam: Exam }) {
  const navigate = useNavigate();
  const start = useMutation({
    mutationFn: (mode: Mode) => startExam({ data: { examId: exam.id, mode } }),
    onSuccess: (attempt) => {
      void navigate({
        to: "/materie/$materia/tentativi/$tentativo",
        params: { materia: exam.id, tentativo: attempt.id },
        search: {
          domanda:
            Math.max(
              0,
              attempt.answers.findIndex((answer) => !hasAnswer(answer)),
            ) + 1,
        },
      });
    },
  });
  const missing = exam.categorie.filter(
    (c) => exam.domande.filter((q) => q.categoria === c.id).length < c.quota,
  );
  return (
    <Page title={exam.materia} back={backToList}>
      <Card>
        <CardHeader>
          <CardTitle>Esercitazione</CardTitle>
          <CardDescription>
            {exam.categorie.reduce((count, category) => count + category.quota, 0)} domande ·{" "}
            {exam.durataMinuti} min ·{" "}
            {exam.soglia.unita === "sezioni"
              ? exam.soglia.criterio
                ? "Maggioranza di corrette in ogni sezione"
                : exam.soglia.minimi
                  ? "Soglie per sezione"
                  : "Punteggi separati per sezione"
              : `Soglia ${exam.soglia.valore}${exam.soglia.unita === "percentuale-corrette" ? "% di risposte corrette" : exam.soglia.unita === "percentuale" ? "% dei punti" : " punti"}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="exam-actions grid w-full gap-2 sm:grid-cols-3">
            <Button
              size="lg"
              disabled={start.isPending || missing.length > 0}
              onClick={() => start.mutate("simulazione")}
            >
              <Play aria-hidden="true" /> Avvia simulazione
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={start.isPending || missing.length > 0}
              onClick={() => start.mutate("allenamento")}
            >
              <BookOpen aria-hidden="true" /> Allenati
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={start.isPending}
              onClick={() => start.mutate("errori")}
            >
              <RotateCcw aria-hidden="true" /> Ripassa gli errori
            </Button>
          </div>
        </CardContent>
        <CardFooter>
          <div className="grid w-full gap-3">
            {missing.length > 0 && (
              <Message
                error={`Completa la banca delle categorie: ${missing.map((item) => item.nome).join(", ")}.`}
              />
            )}
            <Message error={start.error} />
            <details className="rounded-lg border px-3">
              <summary className="cursor-pointer py-3 text-sm font-medium">
                Composizione del test
              </summary>
              <div className="pb-3">
                <ExamComposition categories={exam.categorie} />
              </div>
            </details>
          </div>
        </CardFooter>
      </Card>
      <nav className="grid grid-cols-2 gap-2 sm:flex" aria-label="Azioni della materia">
        <WorkspaceLink
          variant="outline"
          destination={{ to: "/materie/$materia/tentativi", params: { materia: exam.id } }}
        >
          <History aria-hidden="true" /> Storico
        </WorkspaceLink>
        <WorkspaceLink
          variant="outline"
          destination={{ to: "/materie/$materia/configurazione", params: { materia: exam.id } }}
        >
          <Settings aria-hidden="true" /> Configura esame
        </WorkspaceLink>
      </nav>
      <ExamProgress exam={exam} />
    </Page>
  );
}

function ExamComposition({ categories }: { categories: Exam["categorie"] }) {
  const active = categories.filter((category) => category.quota > 0);
  const sections = new Map<string, typeof active>();
  for (const category of active) {
    const section = category.sezione ?? category.nome;
    const children = sections.get(section) ?? [];
    children.push(category);
    sections.set(section, children);
  }

  return (
    <section aria-label="Composizione del test">
      <ul className="divide-y rounded-lg border">
        {[...sections].map(([section, children]) => {
          const total = children.reduce((count, category) => count + category.quota, 0);
          const hasChildren = children.length !== 1 || children[0].nome !== section;
          return (
            <li key={section} className="px-3 py-3 sm:px-4">
              <div className="flex justify-between gap-3 font-medium">
                <span>{section}</span>
                <span className="tabular-nums">{total}</span>
              </div>
              {hasChildren && (
                <ul className="mt-2 grid gap-2 border-l pl-3 text-sm text-muted-foreground">
                  {children.map((category) => (
                    <li key={category.id} className="flex justify-between gap-3">
                      <span>{category.nome}</span>
                      <span className="tabular-nums">{category.quota}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ExamEditor({ exam, onClose }: { exam?: Exam; onClose: (id?: string) => void }) {
  const [fileError, setFileError] = useState<unknown>();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async (source: string) => {
      let input: unknown;
      try {
        input = JSON.parse(source);
      } catch {
        throw new Error("Il testo deve essere un JSON valido.");
      }
      const parsed = examSchema.safeParse(input);
      if (!parsed.success)
        throw new Error(
          parsed.error.issues
            .map((item) => `${item.path.join(".") || "Esame"} — ${item.message}`)
            .join("\n"),
        );
      await saveExam({ data: parsed.data });
      return parsed.data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["exams"] });
      onClose(id);
    },
  });
  const form = useForm({
    defaultValues: { source: exam ? JSON.stringify(exam, null, 2) : "" },
    onSubmit: ({ value }) => save.mutateAsync(value.source).catch(() => {}),
  });
  return (
    <form
      className="min-w-0"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <Card>
        <CardHeader>
          {exam && <CardTitle>{exam.materia}</CardTitle>}
          <CardDescription>
            Formato JSON v1. Lo stesso ID aggiorna una materia esistente e conserva i suoi
            risultati.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4">
            <div className="grid gap-2 sm:flex sm:flex-wrap">
              <Button
                variant="outline"
                type="button"
                onClick={() => form.setFieldValue("source", JSON.stringify(demo, null, 2))}
              >
                Carica modello
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(demo, null, 2))}`}
                    download="esame-v1.json"
                  />
                }
              >
                Scarica modello
              </Button>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="exam-file">File JSON</Label>
              <Input
                id="exam-file"
                type="file"
                accept=".json,application/json"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    try {
                      form.setFieldValue("source", await file.text());
                      setFileError(undefined);
                    } catch (error) {
                      setFileError(error);
                    }
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="exam-json">Configurazione</Label>
              <form.Field name="source">
                {(field) => (
                  <Textarea
                    id="exam-json"
                    rows={18}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    spellCheck={false}
                    required
                  />
                )}
              </form.Field>
            </div>
            <div className="whitespace-pre-line">
              <Message error={fileError ?? save.error} />
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Button size="lg" type="submit" disabled={save.isPending}>
              Salva esame
            </Button>
            <Button size="lg" type="button" variant="outline" onClick={() => onClose()}>
              Annulla
            </Button>
          </div>
        </CardFooter>
      </Card>
    </form>
  );
}
