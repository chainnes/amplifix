import { describe, expect, it } from "vitest";
import {
  analysisWindow,
  buildScoreReport,
  gradeLabel,
  percentScore,
  scoreFrames,
  streakStats,
  type ScoredNote,
} from "./scoring.ts";

function frames(cents: number, count: number, target = 60) {
  const midi = target + cents / 100;
  return Array.from({ length: count }, () => ({ midi, clarity: 1 }));
}

describe("scoreFrames", () => {
  it("marks a centered note perfect", () => {
    const score = scoreFrames(60, frames(10, 8));
    expect(score.judgment).toBe("perfect");
    expect(score.points).toBe(100);
    expect(score.cents).toBeCloseTo(10, 5);
  });

  it("treats the 25 and 50 cent edges as perfect and good", () => {
    expect(scoreFrames(60, frames(25, 6)).judgment).toBe("perfect");
    expect(scoreFrames(60, frames(-25, 6)).judgment).toBe("perfect");
    expect(scoreFrames(60, frames(25.2, 6)).judgment).toBe("good");
    expect(scoreFrames(60, frames(50, 6)).judgment).toBe("good");
    expect(scoreFrames(60, frames(50, 6)).points).toBe(80);
    expect(scoreFrames(60, frames(-50.4, 6)).judgment).toBe("off");
  });

  it("keeps the cent reading when the note is out of tune", () => {
    const score = scoreFrames(60, frames(70, 8));
    expect(score.judgment).toBe("off");
    expect(score.points).toBe(0);
    expect(score.cents).toBeCloseTo(70, 5);
  });

  it("uses the median so one wild frame does not decide the note", () => {
    const samples = frames(8, 5);
    samples.push({ midi: 60 + 80 / 100, clarity: 1 });
    const score = scoreFrames(60, samples);
    expect(score.judgment).toBe("perfect");
    expect(score.cents).toBeCloseTo(8, 5);
  });

  it("marks silence and thin coverage as missed", () => {
    expect(scoreFrames(60, []).judgment).toBe("unheard");
    expect(scoreFrames(60, Array.from({ length: 8 }, () => ({ midi: null, clarity: 0 }))).judgment).toBe(
      "unheard",
    );
    const sparse = [
      ...frames(0, 2),
      ...Array.from({ length: 8 }, () => ({ midi: null, clarity: 0.2 })),
    ];
    expect(scoreFrames(60, sparse).judgment).toBe("unheard");
  });

  it("ignores frames under the clarity gate", () => {
    const muddy = Array.from({ length: 8 }, () => ({ midi: 60, clarity: 0.5 }));
    expect(scoreFrames(60, muddy).judgment).toBe("unheard");
  });
});

describe("analysisWindow", () => {
  it("trims the attack and stays inside a long note", () => {
    const [start, end] = analysisWindow(10, 2);
    expect(start).toBeGreaterThan(10);
    expect(end).toBeLessThan(12);
    expect(end - start).toBeGreaterThan(1);
  });

  it("still returns a forward window for a short note", () => {
    const [start, end] = analysisWindow(4, 0.12);
    expect(end).toBeGreaterThan(start);
    expect(start).toBeGreaterThanOrEqual(4);
    expect(end).toBeLessThanOrEqual(4.12 + 1e-9);
  });
});

describe("report", () => {
  const phrases = [
    { id: "a", label: "First" },
    { id: "b", label: "Second" },
  ];

  function note(partial: Partial<ScoredNote> & Pick<ScoredNote, "id" | "judgment" | "cents" | "name">): ScoredNote {
    return {
      phraseId: "a",
      phraseLabel: "First",
      midi: 60,
      points: partial.judgment === "perfect" ? 100 : partial.judgment === "good" ? 80 : 0,
      ...partial,
    };
  }

  it("scores a phrase from its notes and names a grade", () => {
    const notes = [
      note({ id: "1", judgment: "perfect", cents: 4, name: "C4" }),
      note({ id: "2", judgment: "good", cents: 40, name: "D4" }),
      note({ id: "3", judgment: "off", cents: -70, name: "E4", phraseId: "b", phraseLabel: "Second" }),
    ];
    const report = buildScoreReport(phrases, notes);
    expect(report.percent).toBe(percentScore(notes));
    expect(report.percent).toBe(60);
    expect(report.grade).toBe("Holding the line");
    expect(report.phrases.map((phrase) => phrase.label)).toEqual(["First", "Second"]);
    expect(report.phrases[0]?.percent).toBe(90);
    expect(report.bestCombo).toBe(2);
    expect(report.sharp.map((lean) => lean.name)).toContain("D4");
    expect(report.flat.map((lean) => lean.name)).toContain("E4");
    expect(report.counts.perfect).toBe(1);
  });

  it("groups the note that keeps showing up on the flat side", () => {
    const notes = [
      note({ id: "1", judgment: "good", cents: -30, name: "G4" }),
      note({ id: "2", judgment: "good", cents: -36, name: "G4" }),
      note({ id: "3", judgment: "perfect", cents: 4, name: "A4" }),
    ];
    const report = buildScoreReport(phrases, notes);
    expect(report.flat[0]).toMatchObject({ name: "G4", count: 2 });
    expect(report.flat[0]?.averageCents).toBeCloseTo(-33, 5);
    expect(report.sharp).toEqual([]);
  });

  it("walks the grade bands", () => {
    expect(gradeLabel(92)).toBe("Section leader");
    expect(gradeLabel(91)).toBe("In the pocket");
    expect(gradeLabel(80)).toBe("In the pocket");
    expect(gradeLabel(79)).toBe("Holding the line");
    expect(gradeLabel(60)).toBe("Holding the line");
    expect(gradeLabel(59)).toBe("Finding the center");
    expect(gradeLabel(40)).toBe("Finding the center");
    expect(gradeLabel(39)).toBe("Warm-up lap");
  });

  it("resets the streak after a miss", () => {
    expect(streakStats(["perfect", "good", "off", "perfect", "good", "good"]).best).toBe(3);
    expect(streakStats(["perfect", "good", "off", "perfect"]).current).toBe(1);
  });
});
