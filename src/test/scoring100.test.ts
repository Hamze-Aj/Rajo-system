import { describe, expect, it } from "vitest";
import {
  buildScoreQuickPicks,
  computeSubacPreview,
} from "@/features/teacher/teacherLogic";

// 100-point day: Attendance 10 + Cashir 15 + Cashir Dambeed 20 + Subac 55.
const subac55 = {
  subac_starting_score: 55,
  subac_deduction_per_ayah: 5,
  subac_floor: 0,
  strong_threshold: 38.5,
};

describe("100-point day scoring (Subac out of 55)", () => {
  it("starts Subac at 55 with no misses", () => {
    const p = computeSubacPreview(0, subac55);
    expect(p.startingScore).toBe(55);
    expect(p.remainingScore).toBe(55);
  });

  it("3 missed Ayahs => 40", () => {
    expect(computeSubacPreview(3, subac55).remainingScore).toBe(40);
  });

  it("2 missed Ayahs => 45", () => {
    expect(computeSubacPreview(2, subac55).remainingScore).toBe(45);
  });

  it("11 or more missed Ayahs => floor 0, never negative", () => {
    const p = computeSubacPreview(11, subac55);
    expect(p.remainingScore).toBe(0);
    expect(p.hitFloor).toBe(true);
    expect(computeSubacPreview(30, subac55).remainingScore).toBe(0);
  });

  it("strong at 70% of 55 (38.5)", () => {
    expect(computeSubacPreview(3, subac55).isStrong).toBe(true); // 40
    expect(computeSubacPreview(4, subac55).isStrong).toBe(false); // 35
  });

  it("falls back to a 55 starting score when the rule omits it", () => {
    const p = computeSubacPreview(0, {
      subac_starting_score: null,
      subac_deduction_per_ayah: null,
      subac_floor: null,
      strong_threshold: null,
    });
    expect(p.startingScore).toBe(55);
  });

  it("Cashir quick picks cover 0..15 and include the new maximum 15", () => {
    const picks = buildScoreQuickPicks(0, 15);
    expect(picks[0]).toBe(0);
    expect(picks[picks.length - 1]).toBe(15);
    expect(Math.max(...picks)).toBe(15);
  });

  it("perfect day totals 100", () => {
    const attendance = 10;
    const cashir = 15;
    const dambeed = 20;
    const subac = computeSubacPreview(0, subac55).remainingScore;
    expect(attendance + cashir + dambeed + subac).toBe(100);
  });
});
