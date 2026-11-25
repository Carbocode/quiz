import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { Answer, Exam, Mode, Question } from "./exam";

export const exams = sqliteTable("exams", {
  id: text().primaryKey(),
  config: text({ mode: "json" }).$type<Exam>().notNull(),
});

export const attempts = sqliteTable("attempts", {
  id: text().primaryKey(),
  examId: text().notNull(),
  mode: text().$type<Mode>().notNull(),
  questions: text({ mode: "json" }).$type<Question[]>().notNull(),
  threshold: text({ mode: "json" }).$type<Exam["soglia"]>().notNull(),
  scoring: text({ mode: "json" }).$type<Exam["punteggi"]>().notNull(),
  startedAt: integer().notNull(),
  deadline: integer(),
  answers: text({ mode: "json" }).$type<Answer[]>().notNull(),
  submittedAt: integer(),
  manual: text({ mode: "json" }).$type<Record<string, boolean>>(),
  finishedAt: integer(),
  score: real(),
});
