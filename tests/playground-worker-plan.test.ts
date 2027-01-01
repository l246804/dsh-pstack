import { describe, expect, it } from "vite-plus/test";
import {
  applicableScenarioIds,
  parsePort,
  parseScenarioIds,
  resolvePrepareSelection,
  selectWorkersToStop,
  targetNameFor,
} from "../playground/scripts/lib/worker-plan.ts";

const scenarios = [
  { id: "inline-video-playback", targets: ["native", "native-render"] },
  { id: "subagent-interrupt", targets: ["native", "adapted"] },
  { id: "setup-pstack-write", targets: ["adapted"] },
];

describe("playground (variant, environment) -> dsh-wpp target mapping", () => {
  it("maps base and render combinations to native and adapted targets", () => {
    expect(targetNameFor("native", "base")).toBe("native");
    expect(targetNameFor("adapted", "base")).toBe("adapted");
    expect(targetNameFor("native", "render")).toBe("native-render");
    expect(targetNameFor("adapted", "render")).toBe("adapted-render");
  });
  it("maps preview and ui to dedicated manual targets and rejects native manual workers", () => {
    expect(targetNameFor("adapted", "preview")).toBe("preview");
    expect(targetNameFor("adapted", "ui")).toBe("ui");
    expect(() => targetNameFor("native", "preview")).toThrow(/adapted/);
    expect(() => targetNameFor("native", "ui")).toThrow(/adapted/);
    expect(() => targetNameFor("adapted", "unknown")).toThrow(/environment/);
  });
});

describe("prepare selection", () => {
  it("lists applicable scenarios per target like the old --list flag", () => {
    expect(applicableScenarioIds(scenarios, targetNameFor("native", "base"))).toEqual([
      "inline-video-playback",
      "subagent-interrupt",
    ]);
    expect(applicableScenarioIds(scenarios, targetNameFor("native", "render"))).toEqual([
      "inline-video-playback",
    ]);
    expect(applicableScenarioIds(scenarios, targetNameFor("adapted", "base"))).toEqual([
      "subagent-interrupt",
      "setup-pstack-write",
    ]);
  });
  it("rejects scenarios that do not apply to the selected combination before starting", () => {
    expect(() =>
      resolvePrepareSelection({
        variant: "native",
        environment: "base",
        scenarioIds: ["setup-pstack-write"],
        list: false,
        available: scenarios,
      }),
    ).toThrow(/does not run in native\/base/);
    expect(() =>
      resolvePrepareSelection({
        variant: "adapted",
        environment: "ui",
        scenarioIds: ["setup-pstack-write"],
        list: false,
        available: scenarios,
      }),
    ).toThrow(/manual environment/);
  });
  it("requires scenarios for base/render runs and validates ports", () => {
    expect(() =>
      resolvePrepareSelection({
        variant: "native",
        environment: "base",
        scenarioIds: [],
        list: false,
        available: scenarios,
      }),
    ).toThrow(/--scenarios/);
    expect(parsePort("8989")).toBe(8989);
    expect(() => parsePort("0")).toThrow();
    expect(() => parsePort("abc")).toThrow();
    expect(parseScenarioIds("a, b,,a")).toEqual(["a", "b"]);
  });
});

describe("stop selection", () => {
  const workers = [
    { target: "preview", scenario: null, configFile: "/c" },
    { target: "ui", scenario: null, configFile: "/c" },
    { target: "adapted", scenario: "setup-pstack-write", configFile: "/c" },
    { target: "native", scenario: "subagent-interrupt", configFile: "/c" },
  ];
  it("selects preview close, ui close, variant/environment scope, single scenario and all", () => {
    expect(selectWorkersToStop(workers, { target: "preview" }, "/c").map((w) => w.target)).toEqual([
      "preview",
    ]);
    expect(selectWorkersToStop(workers, { environment: "ui" }, "/c").map((w) => w.target)).toEqual([
      "ui",
    ]);
    expect(
      selectWorkersToStop(workers, { variant: "adapted", environment: "base" }, "/c").map(
        (w) => w.scenario,
      ),
    ).toEqual(["setup-pstack-write"]);
    expect(
      selectWorkersToStop(workers, { scenarioIds: ["subagent-interrupt"] }, "/c").map(
        (w) => w.target,
      ),
    ).toEqual(["native"]);
    expect(selectWorkersToStop(workers, { all: true }, "/c")).toHaveLength(4);
    expect(selectWorkersToStop(workers, { all: true }, "/other")).toHaveLength(0);
  });
});
