type Status = "draft" | "published";

/** Each save starts after its predecessor so a newly assigned ID and publication
 * status are available to every subsequent operation in this editor. */
export function createExperimentSaveQueue(
  save: (status: Status, automatic: boolean) => Promise<void>,
  delay: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = Promise.resolve();

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }

  function enqueue(status: Status, automatic: boolean) {
    const run = pending.then(() => save(status, automatic));
    pending = run.catch(() => {});
    return run;
  }

  return {
    cancel,
    schedule() {
      cancel();
      timer = setTimeout(() => { void enqueue("draft", true); }, delay);
    },
    flushDraft() {
      cancel();
      return enqueue("draft", true);
    },
    manual(status: Status) {
      cancel();
      return enqueue(status, false);
    },
  };
}
