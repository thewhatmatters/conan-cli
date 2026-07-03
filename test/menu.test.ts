import { test } from "node:test";
import assert from "node:assert/strict";

import { methodOptions, runMenu, topLevelOptions } from "../src/menu.js";
import type { Method } from "../src/registry.js";

function fakeMethod(overrides: Partial<Method> = {}): Method {
  return {
    id: "karpathy",
    name: "Karpathy",
    description: "Deep spec interview",
    skill: "karpathy-spec",
    detects: ["new", "existing"],
    outputs: ["PRD.md"],
    stages: [{ id: "goal", title: "Excavate the goal", prompt: "stages/1-goal.md", exitable: true }],
    dir: "/methods/karpathy",
    ...overrides,
  };
}

test("non-TTY skips the menu entirely and resolves to start-claude", async () => {
  const choice = await runMenu([fakeMethod()], { isTTY: false });
  assert.deepEqual(choice, { kind: "start-claude" });
});

test("top-level menu has Methods, an inert Create a Method, and the escape hatch", () => {
  const options = topLevelOptions();
  assert.deepEqual(
    options.map((o) => o.value),
    ["methods", "create-method", "start-claude"],
  );
  const create = options.find((o) => o.value === "create-method");
  assert.ok(create?.label.includes("coming soon"), "inert entry must be visibly disabled");
  assert.ok(options.some((o) => o.label === "Start Claude instead"));
});

test("method submenu options come from the registry, name + description each", () => {
  const methods = [
    fakeMethod(),
    fakeMethod({ id: "conan", name: "conan", description: "House environment scaffolder" }),
  ];
  const options = methodOptions(methods);
  assert.deepEqual(
    options.map((o) => ({ label: o.label, hint: o.hint })),
    [
      { label: "Karpathy", hint: "Deep spec interview" },
      { label: "conan", hint: "House environment scaffolder" },
    ],
  );
  assert.equal(options[0]?.value.skill, "karpathy-spec");
});
