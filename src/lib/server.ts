import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import acquisizione from "../esami/acquisizione.json";
import primoSoccorso from "../esami/primo-soccorso.json";
import demo from "../esempio.json";
import {
  answerSchema,
  examSchema,
  grade,
  hasAnswer,
  modeSchema,
  evaluateResult,
  points,
  publicQuestion,
  shuffled,
  solution,
  validAnswer,
} from "./exam";
import { attempts, exams } from "./schema";

const bindings = env as unknown as { DB: D1Database };
const db = () => drizzle(bindings.DB);
const builtInExams = [examSchema.parse(acquisizione), examSchema.parse(primoSoccorso)];
const demoExam = examSchema.parse(demo);
export const listExams = createServerFn().handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  const saved = await db().select().from(exams);
  const configs = saved.map((row) => row.config);
  return [
    ...builtInExams.filter((exam) => !configs.some((saved) => saved.id === exam.id)),
    ...(configs.length ? configs : [demoExam]),
  ];
});
export const saveExam = createServerFn({ method: "POST" })
  .validator(examSchema)
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    await db()
      .insert(exams)
      .values({ id: data.id, config: data })
      .onConflictDoUpdate({ target: exams.id, set: { config: data } });
  });

async function getAttempt(id: string) {
  const [row] = await db().select().from(attempts).where(eq(attempts.id, id));
  if (!row) throw new Error("Tentativo non trovato.");
  return row;
}

const attemptView = (row: typeof attempts.$inferSelect) => ({
  id: row.id,
  mode: row.mode,
  deadline: row.deadline,
  answers: row.answers,
  submitted: row.submittedAt !== null,
  questions: row.questions.map(publicQuestion),
});

export const readAttempt = createServerFn()
  .validator(z.object({ examId: z.string(), id: z.uuid() }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const [row] = await db()
      .select()
      .from(attempts)
      .where(and(eq(attempts.examId, data.examId), eq(attempts.id, data.id)));
    if (!row) return null;
    return { ...attemptView(row), storedResult: row.finishedAt ? resultView(row) : null };
  });

export const deleteAttempt = createServerFn({ method: "POST" })
  .validator(z.object({ examId: z.string(), id: z.uuid() }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    await db()
      .delete(attempts)
      .where(and(eq(attempts.examId, data.examId), eq(attempts.id, data.id)));
  });

export const startExam = createServerFn({ method: "POST" })
  .validator(z.object({ examId: z.string(), mode: modeSchema }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const [pending] = await db()
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.examId, data.examId),
          eq(attempts.mode, data.mode),
          isNull(attempts.finishedAt),
        ),
      )
      .orderBy(desc(attempts.startedAt))
      .limit(1);
    if (pending) return attemptView(pending);
    const [stored] = await db().select().from(exams).where(eq(exams.id, data.examId));
    const exam =
      stored?.config ?? [...builtInExams, demoExam].find((item) => item.id === data.examId);
    if (!exam) throw new Error("Materia non trovata.");
    const questions =
      data.mode === "errori"
        ? []
        : shuffled(
            exam.categorie.flatMap((category) => {
              const matching = exam.domande.filter((q) => q.categoria === category.id);
              if (matching.length < category.quota)
                throw new Error(
                  `Categoria ${category.nome}: servono ${category.quota} domande, disponibili ${matching.length}.`,
                );
              return shuffled(matching).slice(0, category.quota);
            }),
          );
    if (data.mode === "errori") {
      const rows = await db()
        .select()
        .from(attempts)
        .where(and(eq(attempts.examId, exam.id), isNotNull(attempts.finishedAt)))
        .orderBy(desc(attempts.finishedAt));
      const mostRecent = new Map<string, boolean>();
      for (const row of rows)
        row.questions.forEach((question, i) => {
          if (!mostRecent.has(question.id))
            mostRecent.set(
              question.id,
              row.manual?.[question.id] ?? grade(question, row.answers[i]),
            );
        });
      questions.push(
        ...shuffled(exam.domande.filter((q) => mostRecent.get(q.id) === false)).slice(0, 200),
      );
    }
    if (!questions.length) throw new Error("Nessuna domanda da ripassare.");
    const startedAt = Date.now();
    const [row] = await db()
      .insert(attempts)
      .values({
        id: crypto.randomUUID(),
        examId: exam.id,
        mode: data.mode,
        questions: questions.map((question) => ({
          ...question,
          sezione: exam.categorie.find((c) => c.id === question.categoria)?.sezione,
        })),
        startedAt,
        threshold: exam.soglia,
        scoring: exam.punteggi,
        answers: questions.map(() => null),
        deadline: data.mode === "simulazione" ? startedAt + exam.durataMinuti * 60_000 : null,
      })
      .returning();
    return attemptView(row);
  });

function review(row: typeof attempts.$inferSelect) {
  return row.questions.map((question, i) => {
    const answer = row.answers[i];
    const rule = row.scoring[question.tipo];
    const manual =
      (question.tipo === "aperta" || question.tipo === "riempimento") && hasAnswer(answer);
    const correct = manual ? (row.manual?.[question.id] ?? null) : grade(question, answer);
    return {
      ...publicQuestion(question),
      answer,
      correct,
      manual,
      points: manual
        ? correct === null
          ? null
          : correct
            ? rule.corretta
            : rule.errata
        : points(question, answer, rule),
      maximum: rule.corretta,
      solution: solution(question),
      explanation: question.spiegazione,
    };
  });
}

function resultView(row: typeof attempts.$inferSelect) {
  const details = review(row);
  return { review: details, ...evaluateResult(row.threshold, details, row.mode) };
}

export const answerQuestion = createServerFn({ method: "POST" })
  .validator(
    z.object({ id: z.uuid(), position: z.number().int().min(0).max(199), answer: answerSchema }),
  )
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const row = await getAttempt(data.id);
    if (row.submittedAt || (row.deadline && Date.now() >= row.deadline))
      throw new Error("Il tentativo è chiuso.");
    const question = row.questions[data.position];
    if (!question) throw new Error("Domanda non trovata.");
    if (row.mode !== "simulazione" && hasAnswer(row.answers[data.position]))
      return review(row)[data.position];
    if (!validAnswer(question, data.answer))
      throw new Error("Risposta incompatibile con il tipo di domanda.");
    const path = "$[" + data.position + "]";
    const answerJson = JSON.stringify(hasAnswer(data.answer) ? data.answer : null);
    const [updated] = await db()
      .update(attempts)
      .set({ answers: sql`json_set(${attempts.answers}, ${path}, json(${answerJson}))` })
      .where(
        and(
          eq(attempts.id, row.id),
          isNull(attempts.submittedAt),
          sql`(${attempts.deadline} is null or ${attempts.deadline} > ${Date.now()})`,
          row.mode === "simulazione"
            ? undefined
            : sql`json_extract(${attempts.answers}, ${path}) is null`,
        ),
      )
      .returning();
    if (!updated)
      throw new Error(
        "Risposta non salvata: il tentativo è chiuso o la risposta è già registrata.",
      );
    if (row.mode === "simulazione") return null;
    return review(updated)[data.position];
  });

export const finishExam = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.uuid(), manual: z.record(z.string(), z.boolean()).optional() }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    if (data.manual === undefined) {
      await db()
        .update(attempts)
        .set({ submittedAt: Date.now() })
        .where(and(eq(attempts.id, data.id), isNull(attempts.submittedAt)));
    }
    const row = await getAttempt(data.id);
    if (!row.submittedAt) throw new Error("Consegna prima il test.");
    if (!row.finishedAt && data.manual) {
      const pending = review(row).filter((item) => item.manual);
      const marks = data.manual;
      row.manual = Object.fromEntries(
        pending
          .filter((item) => Object.hasOwn(marks, item.id))
          .map((item) => [item.id, marks[item.id]]),
      );
    }
    const result = resultView(row);
    const { score } = result;
    if (score === null) return result;
    if (!row.finishedAt) {
      const [updated] = await db()
        .update(attempts)
        .set({ finishedAt: Date.now(), score, manual: row.manual })
        .where(and(eq(attempts.id, row.id), isNull(attempts.finishedAt)))
        .returning();
      if (!updated) throw new Error("Il risultato è già stato registrato. Riapri il tentativo.");
    }
    return result;
  });

export const progress = createServerFn()
  .validator(z.string())
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const rows = await db()
      .select()
      .from(attempts)
      .where(and(eq(attempts.examId, data), isNotNull(attempts.finishedAt)))
      .orderBy(desc(attempts.finishedAt));
    return rows.map((row) => ({
      id: row.id,
      examId: row.examId,
      mode: row.mode,
      date: row.finishedAt!,
      duration: Math.max(
        0,
        Math.min(row.submittedAt!, row.deadline ?? row.submittedAt!) - row.startedAt,
      ),
      score: row.score!,
      total: row.questions.length,
      maximum: row.questions.reduce((sum, q) => sum + row.scoring[q.tipo].corretta, 0),
      passed: evaluateResult(row.threshold, review(row), row.mode).passed,
      categories: row.questions.map((q, i) => ({
        id: q.categoria,
        questionId: q.id,
        outcome: !hasAnswer(row.answers[i])
          ? ("Omesse" as const)
          : (row.manual?.[q.id] ?? grade(q, row.answers[i]))
            ? ("Corrette" as const)
            : ("Errate" as const),
      })),
    }));
  });
