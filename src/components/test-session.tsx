import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDot,
  CircleHelp,
  CircleMinus,
  CircleX,
  Grid2X2,
  Send,
  Timer,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { answerQuestion, finishExam, type readAttempt, type startExam } from "@/lib/server";
import { hasAnswer, type Answer, type Exam } from "@/lib/exam";
import { Message } from "@/components/message";

type Attempt = Awaited<ReturnType<typeof startExam>>;
type Correction = NonNullable<Awaited<ReturnType<typeof answerQuestion>>>;
const titles = {
  singola: "Scelta singola",
  multipla: "Scelta multipla",
  aperta: "Risposta aperta",
  riempimento: "Riempimento",
};
const outcomes = {
  correct: { singular: "Corretta", plural: "Corrette", variant: "success", icon: CircleCheck },
  incorrect: { singular: "Errata", plural: "Errate", variant: "destructive", icon: CircleX },
  omitted: { singular: "Omessa", plural: "Omesse", variant: "warning", icon: CircleMinus },
  pending: {
    singular: "Da valutare",
    plural: "Da valutare",
    variant: "secondary",
    icon: CircleHelp,
  },
} as const;

function answerOutcome(item: Correction) {
  if (item.correct === null) return "pending";
  if (!hasAnswer(item.answer)) return "omitted";
  return item.correct ? "correct" : "incorrect";
}

export const number = new Intl.NumberFormat("it", { maximumFractionDigits: 2 });

export function TestSession({
  exam,
  attempt,
  onClose,
  initialPosition,
  onPositionChange,
  renderPage,
  storedResult,
}: {
  exam: Exam;
  attempt: Attempt;
  onClose: () => void;
  initialPosition: number;
  storedResult: NonNullable<Awaited<ReturnType<typeof readAttempt>>>["storedResult"];
  onPositionChange: (index: number) => void;
  renderPage: (
    content: ReactNode,
    exit?: { onClick: () => void; disabled: boolean },
    timer?: ReactNode,
  ) => ReactNode;
}) {
  const client = useQueryClient();
  const [position, setPosition] = useState(initialPosition);
  const [showIndex, setShowIndex] = useState(false);
  const questionTitle = useRef<HTMLHeadingElement>(null);
  const focusQuestion = useRef(false);
  const focusAfterIndex = useRef(false);
  useEffect(() => {
    if (focusQuestion.current) {
      focusQuestion.current = false;
      questionTitle.current?.focus();
    }
  }, [position]);
  const [answers, setAnswers] = useState(attempt.answers);
  const [draft, setDraft] = useState<Answer>(attempt.answers[initialPosition]);
  const [correction, setCorrection] = useState<Correction>();
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now);
  const [automatic, setAutomatic] = useState(false);
  const question = attempt.questions[position];
  const simulation = attempt.mode === "simulazione";
  const remaining = attempt.deadline
    ? Math.max(0, Math.ceil((attempt.deadline - now) / 1000))
    : null;
  const record = useMutation({
    mutationFn: ({ answer, index }: { answer: Answer; index: number }) =>
      answerQuestion({ data: { id: attempt.id, answer, position: index } }),
    onSuccess: (feedback, { answer, index }) => {
      setAnswers((previous) =>
        previous.map((item, i) => (i === index ? (feedback ? feedback.answer : answer) : item)),
      );
    },
  });
  const finish = useMutation({
    mutationFn: (marks?: Record<string, boolean>) =>
      finishExam({ data: { id: attempt.id, manual: marks } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["progress", exam.id] });
    },
  });
  const { mutate, isPending, isSuccess } = finish;
  useEffect(() => {
    if (!attempt.deadline || isSuccess || storedResult) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [attempt.deadline, isSuccess, storedResult]);
  useEffect(() => {
    if (
      (remaining === 0 || attempt.submitted) &&
      !storedResult &&
      !automatic &&
      !isPending &&
      !isSuccess &&
      !record.isPending
    ) {
      setAutomatic(true);
      mutate(undefined);
    }
  }, [
    remaining,
    attempt.submitted,
    storedResult,
    automatic,
    isPending,
    isSuccess,
    record.isPending,
    mutate,
  ]);

  function change(value: Answer) {
    setDraft(value);
    if (simulation) record.mutate({ answer: value, index: position });
  }
  const writing = question.tipo === "aperta" || question.tipo === "riempimento";
  const unsaved = simulation
    ? writing && JSON.stringify(draft) !== JSON.stringify(answers[position])
    : hasAnswer(draft) && !hasAnswer(answers[position]);
  async function saveDraft() {
    if (unsaved && remaining !== 0) await record.mutateAsync({ answer: draft, index: position });
  }
  function go(index: number) {
    void saveDraft()
      .then(() => {
        focusAfterIndex.current = showIndex;
        setShowIndex(false);
        if (index !== position) focusQuestion.current = true;
        setPosition(index);
        if (index !== position) {
          setDraft(answers[index]);
          setCorrection(undefined);
        }
        onPositionChange(index);
      })
      .catch(() => {});
  }
  function verify() {
    void record
      .mutateAsync({ answer: draft, index: position })
      .then((feedback) => setCorrection(feedback ?? undefined))
      .catch(() => {});
  }
  function submit() {
    void saveDraft()
      .then(() => finish.mutate(undefined))
      .catch(() => {});
  }
  function exit() {
    void saveDraft()
      .then(onClose)
      .catch(() => {});
  }

  function clear() {
    setDraft(null);
    record.mutate({ answer: null, index: position });
  }
  function topic(item: { categoria: string; sezione?: string }) {
    const name =
      exam.categorie.find((category) => category.id === item.categoria)?.nome ?? item.categoria;
    return item.sezione && item.sezione !== name ? `${item.sezione} · ${name}` : name;
  }

  const result = finish.data ?? storedResult;
  if (result) {
    const missing = result.review.filter((item) => item.manual && item.correct === null);
    const totals = { correct: 0, incorrect: 0, omitted: 0, pending: 0 };
    for (const item of result.review) totals[answerOutcome(item)]++;
    return renderPage(
      <>
        <Card>
          <CardHeader>
            <CardTitle>
              {result.score === null
                ? "Autovalutazione da completare"
                : `${number.format(result.score)} / ${number.format(result.maximum)} punti`}
            </CardTitle>
            <CardDescription>
              {result.passed === null
                ? result.score === null
                  ? "Confronta le risposte scritte con il riferimento."
                  : "Punteggio di esercitazione"
                : result.passed
                  ? "Soglia raggiunta"
                  : "Soglia da raggiungere"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul
              aria-label="Riepilogo delle risposte"
              className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
            >
              {Object.entries(outcomes).map(([key, outcome]) => {
                const count = totals[key as keyof typeof totals];
                if (key === "pending" && count === 0) return null;
                return (
                  <li key={key}>
                    <Badge variant={outcome.variant}>
                      <outcome.icon aria-hidden="true" /> {count} {outcome.plural}
                    </Badge>
                  </li>
                );
              })}
            </ul>
            {result.score !== null && result.sections.length > 0 && (
              <ul className="grid gap-2">
                {result.sections.map((section) => (
                  <li key={section.name}>
                    {section.name}: {number.format(section.score)} /{" "}
                    {number.format(section.maximum)} punti
                    {section.requiredCorrect !== null &&
                      ` · ${section.correct}/${section.count} corrette (minimo ${section.requiredCorrect})`}
                  </li>
                ))}
              </ul>
            )}
            <Message error={finish.error} />
          </CardContent>
          <CardFooter>
            <div className="flex flex-wrap gap-2">
              {missing.length > 0 && (
                <Button
                  disabled={
                    finish.isPending || missing.some((item) => !Object.hasOwn(manual, item.id))
                  }
                  onClick={() => finish.mutate(manual)}
                >
                  Registra punteggio
                </Button>
              )}
              {result.score !== null && (
                <Button onClick={onClose}>
                  {storedResult ? "Torna allo storico" : "Torna alla materia"}
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>
        {result.review.map((item, index) => {
          const outcome = outcomes[answerOutcome(item)];
          return (
            <Card key={item.id}>
              <CardHeader>
                <CardTitle>
                  {index + 1}. {item.testo.replaceAll("{{}}", "___")}
                </CardTitle>
                <CardDescription>{topic(item)}</CardDescription>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant={outcome.variant}>
                    <outcome.icon aria-hidden="true" /> {outcome.singular}
                  </Badge>
                  {item.points !== null && (
                    <span className="text-sm font-medium tabular-nums">
                      {number.format(item.points)} {Math.abs(item.points) === 1 ? "punto" : "punti"}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <p>La tua risposta: {displayAnswer(item)}</p>
                  <p>Riferimento: {item.solution ?? "Nessuna soluzione fornita"}</p>
                  {item.explanation && <p>{item.explanation}</p>}
                  {item.manual && item.correct === null && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant={manual[item.id] === true ? "default" : "outline"}
                        aria-pressed={manual[item.id] === true}
                        onClick={() => setManual((previous) => ({ ...previous, [item.id]: true }))}
                      >
                        Corretta
                      </Button>
                      <Button
                        variant={manual[item.id] === false ? "default" : "outline"}
                        aria-pressed={manual[item.id] === false}
                        onClick={() => setManual((previous) => ({ ...previous, [item.id]: false }))}
                      >
                        Errata
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </>,
    );
  }

  const locked = record.isPending || finish.isPending || remaining === 0 || attempt.submitted;
  const savedCount = answers.filter(hasAnswer).length;
  const submitted = !simulation && hasAnswer(answers[position]);
  return renderPage(
    <div className="quiz-session">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="grid gap-0.5">
              <p className="text-sm font-semibold tabular-nums">
                Domanda {position + 1} di {attempt.questions.length}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {savedCount} {savedCount === 1 ? "risposta fatta" : "risposte fatte"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Sheet
                open={showIndex}
                onOpenChange={(open) => {
                  if (open) focusAfterIndex.current = false;
                  setShowIndex(open);
                }}
              >
                <SheetTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-lg"
                      variant="outline"
                      aria-label="Indice domande"
                      title="Indice domande"
                    />
                  }
                >
                  <Grid2X2 aria-hidden="true" />
                </SheetTrigger>
                <SheetContent
                  side="right"
                  finalFocus={() =>
                    focusAfterIndex.current ? (questionTitle.current ?? true) : true
                  }
                >
                  <SheetHeader>
                    <SheetTitle>Indice domande</SheetTitle>
                    <SheetDescription>
                      {savedCount} di {attempt.questions.length} risposte fatte
                    </SheetDescription>
                  </SheetHeader>
                  <div className="min-h-0 overflow-y-auto px-4 pb-4">
                    <ol className="quiz-index" aria-label="Indice delle domande">
                      {attempt.questions.map((item, index) => {
                        const answered = hasAnswer(answers[index]);
                        const preview = item.testo.replaceAll("{{}}", "___");
                        return (
                          <li key={item.id} className="min-w-0">
                            <Button
                              size="lg"
                              variant="ghost"
                              data-answered={answered}
                              disabled={locked}
                              aria-label={`Domanda ${index + 1}: ${preview}${answered ? " (risposta fatta)" : " (senza risposta)"}`}
                              aria-current={index === position ? "step" : undefined}
                              title={preview}
                              onClick={() => go(index)}
                            >
                              <span className="text-center tabular-nums">{index + 1}</span>
                              <span className="truncate text-left">{preview}</span>
                              {answered && <CircleDot aria-hidden="true" />}
                            </Button>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
          {!simulation && (
            <CardDescription>
              {topic(question)} · {titles[question.tipo]}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <div className="grid min-w-0 gap-4">
            <fieldset
              disabled={locked || submitted}
              aria-labelledby="question-title"
              className="grid min-w-0 gap-3"
            >
              <h2 id="question-title" tabIndex={-1} ref={questionTitle} className="quiz-question">
                {question.testo.replaceAll("{{}}", "___")}
              </h2>
              {question.tipo === "singola" && (
                <RadioGroup
                  value={typeof draft === "number" ? String(draft) : ""}
                  onValueChange={(value) => change(Number(value))}
                >
                  {question.opzioni?.map((option, index) => (
                    <div className="quiz-option" key={index}>
                      <RadioGroupItem
                        value={String(index)}
                        id={`option-${index}`}
                        disabled={locked || submitted}
                      />
                      <div className="quiz-option-label">
                        <Label htmlFor={`option-${index}`}>{option}</Label>
                      </div>
                    </div>
                  ))}
                </RadioGroup>
              )}
              {question.tipo === "multipla" &&
                question.opzioni?.map((option, index) => {
                  const selected = Array.isArray(draft)
                    ? draft.filter((item) => typeof item === "number")
                    : [];
                  return (
                    <div className="quiz-option" key={index}>
                      <Checkbox
                        id={`option-${index}`}
                        disabled={locked || submitted}
                        checked={selected.includes(index)}
                        onCheckedChange={(checked) =>
                          change(
                            checked
                              ? [...selected, index]
                              : selected.filter((item) => item !== index),
                          )
                        }
                      />
                      <div className="quiz-option-label">
                        <Label htmlFor={`option-${index}`}>{option}</Label>
                      </div>
                    </div>
                  );
                })}
              {question.tipo === "aperta" && (
                <>
                  <Label htmlFor="response">Risposta</Label>
                  <Textarea
                    id="response"
                    rows={4}
                    maxLength={4000}
                    value={typeof draft === "string" ? draft : ""}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                </>
              )}
              {question.tipo === "riempimento" &&
                Array.from({ length: question.numeroSpazi ?? 0 }, (_, index) => {
                  const values = Array.isArray(draft) ? draft : [];
                  return (
                    <div className="grid gap-2" key={index}>
                      <Label htmlFor={`blank-${index}`}>Spazio {index + 1}</Label>
                      <Input
                        id={`blank-${index}`}
                        maxLength={4000}
                        value={String(values[index] ?? "")}
                        onChange={(event) =>
                          setDraft(
                            Array.from({ length: question.numeroSpazi ?? 0 }, (_, i) =>
                              String(i === index ? event.target.value : (values[i] ?? "")),
                            ),
                          )
                        }
                      />
                    </div>
                  );
                })}
            </fieldset>
            {correction && (
              <div
                role="status"
                className={
                  correction.correct === true
                    ? "quiz-feedback quiz-feedback-correct"
                    : correction.correct === false
                      ? "quiz-feedback quiz-feedback-incorrect"
                      : "quiz-feedback"
                }
              >
                <p className="font-semibold">
                  {correction.correct === null
                    ? "Risposta da valutare"
                    : correction.correct
                      ? "Risposta corretta"
                      : "Risposta errata"}
                  .
                </p>
                {correction.solution && <p>Riferimento: {correction.solution}</p>}
                {correction.explanation && <p>{correction.explanation}</p>}
              </div>
            )}
            <Message error={record.error ?? finish.error} />
            {remaining === 0 && <p role="status">Tempo scaduto.</p>}
          </div>
        </CardContent>
        <CardFooter>
          <div className="flex flex-wrap gap-2">
            {!simulation && (
              <Button
                size="lg"
                variant="secondary"
                disabled={locked || !!correction || !hasAnswer(draft)}
                onClick={verify}
              >
                Verifica risposta
              </Button>
            )}
            {simulation && writing && (
              <Button
                size="lg"
                variant="secondary"
                disabled={locked || !unsaved}
                onClick={() => {
                  void saveDraft().catch(() => {});
                }}
              >
                Salva risposta
              </Button>
            )}
            {simulation && (
              <Button
                size="lg"
                variant="ghost"
                disabled={locked || !hasAnswer(draft)}
                onClick={clear}
              >
                Cancella risposta
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>
      <nav className="quiz-navigation" aria-label="Navigazione del test">
        <Button
          size="lg"
          variant="outline"
          aria-label="Precedente"
          title="Domanda precedente"
          disabled={locked || position === 0}
          onClick={() => go(position - 1)}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </Button>
        <Button
          size="lg"
          aria-label="Consegna"
          title="Consegna test"
          variant={position === attempt.questions.length - 1 ? "default" : "outline"}
          disabled={record.isPending || finish.isPending}
          onClick={submit}
        >
          <Send aria-hidden="true" className="size-5" />
        </Button>
        <Button
          size="lg"
          aria-label="Successiva"
          title="Domanda successiva"
          variant={position === attempt.questions.length - 1 ? "outline" : "default"}
          disabled={locked || position === attempt.questions.length - 1}
          onClick={() => go(position + 1)}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </Button>
      </nav>
    </div>,
    { onClick: exit, disabled: record.isPending || finish.isPending },
    remaining === null ? undefined : (
      <Badge variant="outline">
        <Timer aria-hidden="true" />
        <span className="quiz-timer" role="timer" aria-label="Tempo rimanente">
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </span>
      </Badge>
    ),
  );
}

function displayAnswer(item: Correction) {
  if (!hasAnswer(item.answer)) return "Omessa";
  if (typeof item.answer === "number") return item.opzioni?.[item.answer];
  if (Array.isArray(item.answer))
    return item.answer
      .map((value) => (typeof value === "number" ? item.opzioni?.[value] : value || "___"))
      .join(" · ");
  return item.answer;
}
