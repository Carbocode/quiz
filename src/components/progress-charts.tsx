import { pie, polar, radialArc } from "@tanstack/charts/polar";
import { barY, colorLegend, defineChart, dot, lineY } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { useMemo } from "react";
import { number } from "@/components/test-session";
import type { Exam, questionCoverage } from "@/lib/exam";
import type { progress } from "@/lib/server";

type Row = Awaited<ReturnType<typeof progress>>[number];
const normalizedScore = (item: Row) => (item.score / item.maximum) * 100;

export function SimulationChart({
  simulations,
  metric,
}: {
  simulations: Row[];
  metric: "score" | "time";
}) {
  const isScore = metric === "score";
  const label = isScore ? "Punteggio delle simulazioni" : "Tempo impiegato nelle simulazioni";
  const definition = useMemo(() => {
    const rows = simulations
      .slice(0, 20)
      .reverse()
      .map((item, index) => ({
        id: item.id,
        order: simulations.length - Math.min(simulations.length, 20) + index + 1,
        value: isScore ? normalizedScore(item) : item.duration / 60_000,
      }));
    return defineChart({
      marks: [
        lineY(rows, { x: "order", y: "value", stroke: "var(--primary)" }),
        dot(rows, { x: "order", y: "value", fill: "var(--primary)" }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          axis: {
            label: "Simulazione",
            ticks: {
              format: (value) => (Number.isInteger(value) ? String(value) : ""),
            },
          },
        },
        y: {
          scale: scaleLinear,
          domain: isScore
            ? [Math.min(0, ...rows.map((row) => row.value)), 100]
            : [0, Math.max(1, ...rows.map((row) => row.value))],
          grid: true,
          axis: {
            ticks: { format: (value) => `${number.format(value)}${isScore ? "%" : " min"}` },
          },
        },
      },
      tooltip,
    });
  }, [simulations, isScore]);

  return (
    <section className="grid gap-2">
      <h3 className="font-semibold">{label}</h3>
      <Chart definition={definition} height={240} ariaLabel={label} />
    </section>
  );
}

const outcomes = ["Corrette", "Errate", "Omesse"] as const;

export function CategoryChart({
  simulations,
  categories,
}: {
  simulations: Row[];
  categories: Exam["categorie"];
}) {
  const definition = useMemo(() => {
    const counted = new Map<string, Record<(typeof outcomes)[number], number>>();
    for (const item of simulations) {
      for (const observation of item.categories) {
        const counts = counted.get(observation.id) ?? { Corrette: 0, Errate: 0, Omesse: 0 };
        counts[observation.outcome] += 1;
        counted.set(observation.id, counts);
      }
    }
    const names = new Map(categories.map((item) => [item.id, item.nome]));
    const rows = [...counted].flatMap(([id, counts]) => {
      const total = counts.Corrette + counts.Errate + counts.Omesse;
      return outcomes.map((outcome) => ({ id, outcome, percent: (counts[outcome] / total) * 100 }));
    });
    return defineChart({
      marks: [barY(rows, { x: "id", y: "percent", color: "outcome" })],
      scales: {
        x: {
          scale: () => scaleBand().padding(0.25),
          axis: { ticks: { format: (value) => names.get(value) ?? value } },
        },
        y: {
          scale: scaleLinear,
          domain: [0, 100],
          grid: true,
          axis: {
            ticks: { format: (value) => `${number.format(value)}%` },
          },
        },
      },
      color: { legend: colorLegend({ label: "Esito" }) },
      tooltip,
    });
  }, [simulations, categories]);

  return (
    <section className="grid gap-2">
      <h3 className="font-semibold">Risposte per categoria nelle simulazioni</h3>
      <Chart
        definition={definition}
        height={260}
        ariaLabel="Risposte corrette, errate e omesse per categoria"
      />
    </section>
  );
}

export function CoverageChart({ counts }: { counts: ReturnType<typeof questionCoverage> }) {
  const total = counts.correct + counts.incorrect + counts.untouched;
  const rows = useMemo(
    () => [
      { label: "Corrette", count: counts.correct, color: "var(--coverage-correct)" },
      { label: "Errate", count: counts.incorrect, color: "var(--coverage-incorrect)" },
      { label: "Da affrontare", count: counts.untouched, color: "var(--coverage-untouched)" },
    ],
    [counts.correct, counts.incorrect, counts.untouched],
  );
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          polar({
            inset: 5,
            marks: [
              radialArc(
                pie(
                  rows.filter((row) => row.count > 0),
                  { value: "count" },
                ),
                {
                  innerRadius: ({ radius }) => radius * 0.71,
                  cornerRadius: 2,
                  color: "label",
                  key: "label",
                },
              ),
            ],
            scales: { angle: null, radius: null },
          }),
        ],
        scales: { x: null, y: null },
        guides: false,
        margin: 0,
        color: { domain: rows.map((row) => row.label), range: rows.map((row) => row.color) },
      }),
    [rows],
  );

  return (
    <div className="grid min-w-0 items-center gap-4 sm:grid-cols-2">
      <div className="relative mx-auto w-full max-w-48">
        <Chart definition={definition} height={168} ariaLabel="Copertura della banca domande" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid content-center justify-items-center"
        >
          <strong className="text-xl font-semibold tabular-nums">
            {counts.correct + counts.incorrect} / {total}
          </strong>
          <span className="text-xs text-muted-foreground">affrontate</span>
        </div>
      </div>
      <ul className="grid gap-2 text-sm" aria-label="Conteggio delle domande">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="coverage-dot" data-outcome={row.label} />
              {row.label}
            </span>
            <strong className="font-semibold tabular-nums">{row.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
