import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { createExperimentSaveQueue } from "../lib/experiment-save-queue.ts";

test("publishing cancels a draft save scheduled by blur", async () => {
  const saves = [];
  const queue = createExperimentSaveQueue(async (status) => { saves.push(status); }, 1);
  queue.schedule();
  await queue.manual("published");
  await wait(10);
  deepEqual(saves, ["published"]);
});

test("publication runs after an in-flight draft save", async () => {
  const saves = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const queue = createExperimentSaveQueue(async status => {
    saves.push(status);
    if (status === "draft") await gate;
  }, 1);
  queue.schedule();
  await wait(10);
  const published = queue.manual("published");
  equal(saves.length, 1);
  release();
  await published;
  deepEqual(saves, ["draft", "published"]);
});

test("disposing a form cancels pending autosave", async () => {
  const saves = [];
  const queue = createExperimentSaveQueue(async status => { saves.push(status); }, 1);
  queue.schedule();
  queue.cancel();
  await wait(10);
  deepEqual(saves, []);
});

test("flushing a pending draft waits for the save without another timer", async () => {
  const saves = [];
  const queue = createExperimentSaveQueue(async (status, automatic) => {
    saves.push({ status, automatic });
  }, 1);
  queue.schedule();
  await queue.flushDraft();
  await wait(10);
  deepEqual(saves, [{ status: "draft", automatic: true }]);
});
