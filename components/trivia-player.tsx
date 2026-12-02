"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { checkTriviaAnswer } from "@/app/(site)/trivia/actions";
import { FieldIcon } from "@/components/field-icon";
import { FIELD_THEME } from "@/lib/field-theme";
import type { PublicTriviaQuestion, TriviaFeedback } from "@/lib/public-trivia";
import id from "@/messages/id.json";

const copy = id.triviaPlay;
const actionClass = "min-h-touch rounded-xl border-2 border-deep-charcoal bg-science-green px-5 py-2 font-bold enabled:hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-4 disabled:cursor-default disabled:bg-lab-mist";

export function TriviaPlayer({ questions }: { questions: PublicTriviaQuestion[] }) {
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const question = questions[index];
  const field = question?.field_slug;
  const level = question?.level;

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [index]);

  function moveTo(nextIndex: number) {
    moved.current = true;
    setIndex(nextIndex);
  }

  return (
    <div className="mt-7 rounded-3xl border-[3px] border-deep-charcoal bg-cloud-white p-5 sm:p-8">
      {(field || level) && (
        <div id="trivia-question-labels" className="mb-3 flex flex-wrap gap-2">
          {field && (
            <p className={`inline-flex items-center gap-2 rounded-full border-2 border-deep-charcoal px-3 py-1 text-sm font-bold ${FIELD_THEME[field].fill}`}>
              <FieldIcon field={field} className="size-4" />
              {id.field[field]}
            </p>
          )}
          {level && (
            <p className="rounded-full border-2 border-deep-charcoal bg-lab-mist px-3 py-1 text-sm font-bold">
              {copy.difficulties[level]}
            </p>
          )}
        </div>
      )}
      <h2
        ref={heading}
        id="trivia-question"
        aria-describedby={field || level ? "trivia-question-labels" : undefined}
        tabIndex={-1}
        className="text-2xl font-extrabold"
      >
        {question?.prompt ?? copy.finished}
      </h2>
      {question ? (
        <QuestionForm
          key={question.id}
          question={question}
          onNext={() => moveTo(index + 1)}
          last={index === questions.length - 1}
        />
      ) : (
        <button type="button" className={`mt-5 ${actionClass}`} onClick={() => moveTo(0)}>
          {copy.again}
        </button>
      )}
    </div>
  );
}

function QuestionForm({
  question,
  onNext,
  last,
}: {
  question: PublicTriviaQuestion;
  onNext: () => void;
  last: boolean;
}) {
  const [choice, setChoice] = useState("");
  const [feedback, setFeedback] = useState<TriviaFeedback | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || pending || feedback) return;
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await checkTriviaAnswer(question.id, choice);
        if (result) setFeedback(result);
        else setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <form className="mt-5" aria-labelledby="trivia-question" onSubmit={submit}>
      <fieldset disabled={pending || feedback !== null} className="space-y-3">
        <legend className="mb-3 font-semibold">{copy.choose}</legend>
        {question.options.map((option) => (
          <label
            key={option.id}
            className="flex min-h-touch items-center gap-3 rounded-xl border-2 border-web-gray px-4 py-2.5 has-checked:border-deep-charcoal has-checked:bg-lab-mist focus-within:outline-2 focus-within:outline-offset-2"
          >
            <input
              type="radio"
              name="answer"
              value={option.id}
              checked={choice === option.id}
              onChange={() => setChoice(option.id)}
              className="size-5 shrink-0 accent-deep-charcoal"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>
      <div role="status">
        {feedback && (
          <div className="mt-5 rounded-xl bg-lab-mist p-4">
            <p className="font-extrabold">{feedback.correct ? copy.correct : copy.incorrect}</p>
            <p className="mt-1">{feedback.explanation}</p>
          </div>
        )}
        {failed && <p className="mt-4 font-semibold">{copy.answerError}</p>}
      </div>
      {feedback ? (
        <button type="button" className={`mt-5 ${actionClass}`} onClick={onNext}>
          {last ? copy.finish : copy.next}
        </button>
      ) : (
        <button type="submit" className={`mt-5 ${actionClass}`} disabled={!choice || pending}>
          {pending ? copy.checking : copy.check}
        </button>
      )}
    </form>
  );
}
