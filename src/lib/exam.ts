import { z } from "zod";

const text = z.string().trim().min(1).max(4000);
const key = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);
const question = z.object({
  id: key,
  categoria: key,
  sezione: text.optional(),
  testo: text,
  spiegazione: text.optional(),
});
const choices = question.extend({ opzioni: z.array(text).min(2).max(12) });
const index = z.number().int().nonnegative();
const variants = z.array(text).min(1).max(20);

const scoringRule = z
  .object({
    corretta: z.number().min(0).max(100),
    errata: z.number().min(-100).max(100),
    omessa: z.number().min(-100).max(100),
    parziale: z.boolean().optional(),
  })
  .refine(
    (rule) => rule.errata <= rule.corretta && rule.omessa <= rule.corretta,
    "I punti per risposta errata o omessa non possono superare quelli della risposta corretta.",
  );

export const examSchema = z
  .object({
    versione: z.literal(1),
    id: key,
    materia: text,
    durataMinuti: z.number().int().min(1).max(300),
    soglia: z.discriminatedUnion("unita", [
      z.object({ unita: z.literal("percentuale"), valore: z.number().min(0).max(100) }),
      z.object({ unita: z.literal("punti"), valore: z.number().min(-20000).max(20000) }),
      z.object({ unita: z.literal("percentuale-corrette"), valore: z.number().min(0).max(100) }),
      z.object({
        unita: z.literal("sezioni"),
        criterio: z.literal("maggioranza-corrette").optional(),
        minimi: z.record(text, z.number().min(-20000).max(20000)).optional(),
      }),
    ]),
    punteggi: z.object({
      singola: scoringRule,
      multipla: scoringRule,
      aperta: scoringRule,
      riempimento: scoringRule,
    }),
    categorie: z
      .array(
        z.object({
          id: key,
          nome: text,
          sezione: text.optional(),
          quota: z.number().int().min(0).max(200),
        }),
      )
      .min(1)
      .max(40),
    domande: z
      .array(
        z.discriminatedUnion("tipo", [
          choices.extend({ tipo: z.literal("singola"), corretta: index }),
          choices.extend({ tipo: z.literal("multipla"), corrette: z.array(index).min(1).max(12) }),
          question.extend({ tipo: z.literal("aperta"), accettate: variants }),
          question.extend({
            tipo: z.literal("riempimento"),
            spazi: z.array(variants).min(1).max(12),
          }),
        ]),
      )
      .min(1)
      .max(1000),
  })
  .superRefine((exam, ctx) => {
    const error = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: "custom", message, path });
    for (const type of ["singola", "aperta", "riempimento"] as const) {
      if (exam.punteggi[type].parziale)
        error("Il credito parziale automatico è disponibile per la scelta multipla.", [
          "punteggi",
          type,
          "parziale",
        ]);
    }
    const categories = new Set(exam.categorie.map((c) => c.id));
    if (categories.size !== exam.categorie.length)
      error("Gli ID delle categorie devono essere univoci.", ["categorie"]);
    if (exam.soglia.unita === "sezioni") {
      const active = exam.categorie.filter((c) => c.quota > 0);
      const names = new Set(active.map((c) => c.sezione));
      if (names.has(undefined))
        error("Ogni categoria estratta deve appartenere a una sezione.", ["categorie"]);
      const minimi = exam.soglia.minimi;
      if (
        minimi &&
        (Object.keys(minimi).length !== names.size ||
          active.some((c) => !c.sezione || !Object.hasOwn(minimi, c.sezione)))
      ) {
        error("Indica una soglia in punti per ciascuna sezione.", ["soglia", "minimi"]);
      }
    }
    const total = exam.categorie.reduce((sum, c) => sum + c.quota, 0);
    if (total < 1 || total > 200)
      error("Il test deve contenere da 1 a 200 domande.", ["categorie"]);
    if (new Set(exam.domande.map((q) => q.id)).size !== exam.domande.length)
      error("Gli ID delle domande devono essere univoci.", ["domande"]);
    exam.domande.forEach((q, i) => {
      if (!categories.has(q.categoria))
        error("Categoria sconosciuta.", ["domande", i, "categoria"]);
      if (q.tipo === "singola" && q.corretta >= q.opzioni.length)
        error("Indice fuori dalle opzioni.", ["domande", i, "corretta"]);
      if (
        q.tipo === "multipla" &&
        (new Set(q.corrette).size !== q.corrette.length ||
          q.corrette.some((n) => n >= q.opzioni.length))
      )
        error("Gli indici devono essere validi e univoci.", ["domande", i, "corrette"]);
      if (q.tipo === "riempimento" && q.testo.split("{{}}").length - 1 !== q.spazi.length)
        error("Inserisci un segnaposto {{}} per ciascuno spazio.", ["domande", i, "testo"]);
    });
  });

export type Exam = z.infer<typeof examSchema>;
export type Question = Exam["domande"][number];
export const answerSchema = z.union([
  index,
  z.array(index).max(12),
  z.string().max(4000),
  z.array(z.string().max(4000)).max(12),
  z.null(),
]);
export type Answer = z.infer<typeof answerSchema>;
export const modeSchema = z.enum(["simulazione", "allenamento", "errori"]);
export type Mode = z.infer<typeof modeSchema>;

export function publicQuestion(q: Question) {
  return {
    id: q.id,
    categoria: q.categoria,
    sezione: q.sezione,
    testo: q.testo,
    tipo: q.tipo,
    opzioni: "opzioni" in q ? q.opzioni : undefined,
    numeroSpazi: q.tipo === "riempimento" ? q.spazi.length : undefined,
  };
}

export function grade(q: Question, answer: Answer) {
  switch (q.tipo) {
    case "singola":
      return answer === q.corretta;
    case "multipla":
      return (
        Array.isArray(answer) &&
        answer.length === q.corrette.length &&
        q.corrette.every((i) => answer.some((value) => value === i))
      );
    case "aperta":
    case "riempimento":
      return false;
  }
}

export function solution(q: Question) {
  switch (q.tipo) {
    case "singola":
      return q.opzioni[q.corretta];
    case "multipla":
      return q.corrette.map((i) => q.opzioni[i]).join(" · ");
    case "aperta":
      return q.accettate.join(" / ");
    case "riempimento":
      return q.spazi.map((variants) => variants.join(" / ")).join(" · ");
  }
}

export function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function hasAnswer(answer: Answer) {
  if (Array.isArray(answer))
    return answer.some((item) => typeof item === "number" || item.trim().length > 0);
  return answer !== null && (typeof answer !== "string" || answer.trim().length > 0);
}

export function points(q: Question, answer: Answer, rule: Exam["punteggi"][Question["tipo"]]) {
  if (!hasAnswer(answer)) return rule.omessa;
  if (grade(q, answer)) return rule.corretta;
  if (q.tipo !== "multipla" || !rule.parziale || !Array.isArray(answer)) return rule.errata;
  const selections = new Set<number | string>(answer);
  const correct = q.corrette.filter((i) => selections.has(i)).length;
  const fraction = Math.max(0, (2 * correct - selections.size) / q.corrette.length);
  return rule.errata + (rule.corretta - rule.errata) * fraction;
}

export function passingPoints(
  threshold: Extract<Exam["soglia"], { unita: "punti" | "percentuale" }>,
  maximum: number,
) {
  return threshold.unita === "punti" ? threshold.valore : (maximum * threshold.valore) / 100;
}

export function validAnswer(q: Question, answer: Answer) {
  if (answer === null) return true;
  switch (q.tipo) {
    case "singola":
      return typeof answer === "number" && answer < q.opzioni.length;
    case "multipla":
      return (
        Array.isArray(answer) &&
        new Set<number | string>(answer).size === answer.length &&
        answer.every((item) => typeof item === "number" && item < q.opzioni.length)
      );
    case "aperta":
      return typeof answer === "string";
    case "riempimento":
      return (
        Array.isArray(answer) &&
        answer.length === q.spazi.length &&
        answer.every((item) => typeof item === "string")
      );
  }
}

export function evaluateResult(
  threshold: Exam["soglia"],
  details: { sezione?: string; points: number | null; maximum: number; correct: boolean | null }[],
  mode: Mode,
) {
  const sections = new Map<
    string,
    { name: string; score: number; maximum: number; count: number; correct: number }
  >();
  let total = 0;
  let maximum = 0;
  let complete = true;
  let correct = 0;
  for (const item of details) {
    if (item.points === null) complete = false;
    const value = item.points ?? 0;
    total += value;
    if (item.correct) correct++;
    maximum += item.maximum;
    if (item.sezione) {
      const section = sections.get(item.sezione) ?? {
        name: item.sezione,
        score: 0,
        maximum: 0,
        count: 0,
        correct: 0,
      };
      section.score += value;
      section.maximum += item.maximum;
      section.count++;
      if (item.correct) section.correct++;
      sections.set(item.sezione, section);
    }
  }
  const sectionScores = [...sections.values()].map((section) => ({
    ...section,
    requiredCorrect:
      threshold.unita === "sezioni" &&
      threshold.criterio === "maggioranza-corrette" &&
      mode === "simulazione"
        ? Math.floor(section.count / 2) + 1
        : null,
  }));
  let passed: boolean | null = null;
  if (complete) {
    switch (threshold.unita) {
      case "sezioni":
        if (mode !== "simulazione") break;
        if (threshold.criterio === "maggioranza-corrette") {
          passed =
            sectionScores.length > 0 &&
            sectionScores.every((section) => section.correct >= section.requiredCorrect!);
        } else if (
          threshold.minimi &&
          sectionScores.length === Object.keys(threshold.minimi).length
        ) {
          passed = sectionScores.every(
            (section) => section.score + 1e-9 >= threshold.minimi![section.name],
          );
        }
        break;
      case "percentuale-corrette":
        passed = correct * 100 >= threshold.valore * details.length;
        break;
      default:
        passed = total + 1e-9 >= passingPoints(threshold, maximum);
    }
  }
  return { score: complete ? total : null, maximum, passed, sections: sectionScores };
}

export function questionCoverage(
  questions: readonly { id: string }[],
  latestFirst: readonly { questionId: string; outcome: "Corrette" | "Errate" | "Omesse" }[],
) {
  const remaining = new Set(questions.map((question) => question.id));
  const counts = { correct: 0, incorrect: 0, untouched: 0 };
  for (const observation of latestFirst) {
    if (observation.outcome === "Omesse" || !remaining.delete(observation.questionId)) continue;
    if (observation.outcome === "Corrette") counts.correct++;
    else counts.incorrect++;
  }
  counts.untouched = remaining.size;
  return counts;
}
