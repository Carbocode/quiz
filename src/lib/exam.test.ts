import { describe, expect, it } from "vitest";
import acquisizione from "../esami/acquisizione.json";
import primoSoccorso from "../esami/primo-soccorso.json";
import demo from "../esempio.json";
import {
  evaluateResult,
  examSchema,
  grade,
  passingPoints,
  points,
  publicQuestion,
  questionCoverage,
} from "./exam";

const exam = examSchema.parse(demo);
const multi = exam.domande.find((q) => q.tipo === "multipla")!;

describe("Formato esame e punteggio", () => {
  it("valida il modello con le quote per categoria e tutti i tipi di risposta", () => {
    expect(exam.categorie.map((c) => c.quota)).toEqual([3, 3]);
    expect(new Set(exam.domande.map((q) => q.tipo)).size).toBe(4);
    expect(
      examSchema.safeParse({ ...demo, categorie: [demo.categorie[0], demo.categorie[0]] }).success,
    ).toBe(false);
  });

  it("distingue risposta errata, omessa, completa e parziale", () => {
    const rule = { corretta: 2, errata: -1, omessa: -2, parziale: true };
    expect(points(multi, [2, 0], rule)).toBe(2);
    expect(points(multi, [0], rule)).toBe(0.5);
    expect(points(multi, [1], rule)).toBe(-1);
    expect(points(multi, [], rule)).toBe(-2);
    expect(grade(multi, [0, 0])).toBe(false);
  });

  it("calcola la soglia prevista e omette le soluzioni dal payload del test", () => {
    expect(passingPoints({ unita: "punti", valore: 6 }, 12)).toBe(6);
    expect(passingPoints({ unita: "percentuale", valore: 75 }, 12)).toBe(9);
    expect(publicQuestion(multi)).not.toHaveProperty("corrette");
  });
});

describe("Acquisizione di capacità relazionali e gestionali", () => {
  const exam = examSchema.parse(acquisizione);
  const parts = { Relazionale: 16, Gestionale: 10 };
  const attempt = (right: Record<keyof typeof parts, number>) =>
    Object.entries(parts).flatMap(([side, count]) =>
      Array.from({ length: count }, (_, i) => {
        const correct = i < right[side as keyof typeof parts];
        return { sezione: side, points: correct ? 2 : -1, maximum: 2, correct };
      }),
    );

  it("prevede 26 domande con tre opzioni e copertura per categoria", () => {
    expect(exam.domande).toHaveLength(162);
    expect(exam.punteggi.singola).toEqual({ corretta: 2, errata: -1, omessa: -1 });
    for (const [name, target] of Object.entries(parts)) {
      expect(
        exam.categorie.filter((c) => c.sezione === name).reduce((n, c) => n + c.quota, 0),
      ).toBe(target);
    }
    expect(exam.domande.every((q) => q.tipo === "singola" && new Set(q.opzioni).size === 3)).toBe(
      true,
    );
  });

  it("richiede la maggioranza in ciascuna sezione, anche con un totale alto", () => {
    const threshold = JSON.parse(JSON.stringify(exam.soglia));
    const passed = evaluateResult(
      threshold,
      attempt({ Relazionale: 9, Gestionale: 6 }),
      "simulazione",
    );
    expect(passed).toMatchObject({ score: 19, maximum: 52, passed: true });
    expect(passed.sections.map((s) => s.requiredCorrect)).toEqual([9, 6]);
    expect(
      evaluateResult(threshold, attempt({ Relazionale: 16, Gestionale: 5 }), "simulazione").passed,
    ).toBe(false);
    expect(
      evaluateResult(threshold, attempt({ Relazionale: 8, Gestionale: 10 }), "simulazione").passed,
    ).toBe(false);
    expect(
      evaluateResult(threshold, attempt({ Relazionale: 0, Gestionale: 0 }), "simulazione"),
    ).toMatchObject({ score: -26, passed: false });
  });

  it("può invece valutare la percentuale di corrette indipendentemente dai punti", () => {
    const answers = attempt({ Relazionale: 8, Gestionale: 5 });
    expect(
      evaluateResult({ unita: "percentuale-corrette", valore: 50 }, answers, "simulazione").passed,
    ).toBe(true);
    expect(
      evaluateResult({ unita: "percentuale-corrette", valore: 51 }, answers, "simulazione").passed,
    ).toBe(false);
  });
});

describe("Primo soccorso", () => {
  const exam = examSchema.parse(primoSoccorso);

  it("prevede 32 domande, tre scelte per domanda e punteggio 1/0", () => {
    expect(exam.id).toBe("primo-soccorso");
    expect(exam.categorie.reduce((n, c) => n + c.quota, 0)).toBe(32);
    expect(exam.punteggi.singola).toEqual({ corretta: 1, errata: 0, omessa: 0 });
    expect(exam.soglia).toEqual({ unita: "punti", valore: 18 });
    expect(exam.domande).toHaveLength(160);
    expect(exam.domande.every((q) => q.tipo === "singola" && new Set(q.opzioni).size === 3)).toBe(
      true,
    );
    for (const category of exam.categorie) {
      expect(exam.domande.filter((q) => q.categoria === category.id).length).toBeGreaterThanOrEqual(
        category.quota,
      );
    }
  });

  it("assegna 1 punto alle corrette, 0 a errate o omesse e supera la soglia con 18 punti", () => {
    const q = exam.domande.find((item) => item.tipo === "singola")!;
    expect(points(q, q.corretta, exam.punteggi.singola)).toBe(1);
    expect(points(q, (q.corretta + 1) % 3, exam.punteggi.singola)).toBe(0);
    expect(points(q, null, exam.punteggi.singola)).toBe(0);

    const makeAttempt = (right: number) =>
      Array.from({ length: 32 }, (_, i) => ({
        points: i < right ? 1 : 0,
        maximum: 1,
        correct: i < right,
      }));
    expect(evaluateResult(exam.soglia, makeAttempt(18), "simulazione")).toMatchObject({
      score: 18,
      maximum: 32,
      passed: true,
    });
    expect(evaluateResult(exam.soglia, makeAttempt(17), "simulazione")).toMatchObject({
      score: 17,
      maximum: 32,
      passed: false,
    });
  });
});

it("conteggia solo l’ultima risposta data per ogni domanda della banca corrente", () => {
  expect(
    questionCoverage(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [
        { questionId: "a", outcome: "Omesse" },
        { questionId: "a", outcome: "Errate" },
        { questionId: "a", outcome: "Corrette" },
        { questionId: "b", outcome: "Corrette" },
        { questionId: "c", outcome: "Omesse" },
        { questionId: "rimossa", outcome: "Errate" },
      ],
    ),
  ).toEqual({ correct: 1, incorrect: 1, untouched: 1 });
});
