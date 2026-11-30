import { ChevronLeft } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { WaitingItem } from "../../api/types.ts";
import { messageTarget } from "../../api/writing.ts";
import { Age } from "../../parts/Age.tsx";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { isRecordId, RecordLink } from "../../parts/RecordLink.tsx";
import { person } from "../../state/person.ts";
import { heldDetails, heldKey } from "../../state/waiting.ts";
import { taskPath } from "../tasks/paths.ts";
import { AnswerPanel } from "./answers/AnswerPanel.tsx";
import { HeldContent } from "./HeldContent.tsx";
import { KindMark } from "./KindMark.tsx";
import { headline } from "./kinds.ts";

function Fact({ name, children }: { readonly name: string; readonly children: ComponentChildren }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

export function WaitingDetail({ item }: { readonly item: WaitingItem }) {
  const held =
    item.kind === "held draft"
      ? heldDetails.value.get(heldKey(item.project, item.held))
      : undefined;
  // A question with options as data shows them in its answer, not in its text.
  const choice = item.kind === "thread" && item.choice !== undefined;
  // A long question reads as a heading only in its first line.
  const question = (text: string) => {
    const [first, ...rest] = text.split("\n");
    return (
      <>
        <h2 class="question">{first}</h2>
        {rest.length > 0 && !choice && <p class="question-more">{rest.join("\n")}</p>}
      </>
    );
  };
  const asked = headline(item, held);
  return (
    <article class="detail">
      <Link href="/waiting" class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Waiting
      </Link>
      <header class="detail-head">
        <KindMark item={item} />
        <ProjectTag project={item.project} />
        <Age at={item.at} />
      </header>
      {item.kind === "thread" && item.by !== person.value ? (
        <CheckedText project={item.project} target={messageTarget(item.thread, 0)} text={asked}>
          {question}
        </CheckedText>
      ) : (
        question(asked)
      )}
      {held && <HeldContent held={held} />}
      <dl class="facts">
        {item.task && (
          <Fact name="Task">
            <Link href={taskPath(item.project, item.task.id)} class="record-link">
              {item.task.title}
            </Link>{" "}
            <code>{item.task.id}</code>
            {item.task.step && <span class="step">{item.task.step}</span>}
          </Fact>
        )}
        {item.about && item.about.id !== item.task?.id && (
          <Fact name="About">
            {isRecordId(item.about.id) ? (
              <RecordLink project={item.project} id={item.about.id}>
                {item.about.title ?? item.about.id}
              </RecordLink>
            ) : (
              item.about.title
            )}{" "}
            <code>{item.about.id}</code>
          </Fact>
        )}
        <Fact name={item.kind === "thread" ? "Asked by" : "From"}>{item.by}</Fact>
        {"session" in item && item.session && (
          <Fact name="Session">
            <code>{item.session}</code>
          </Fact>
        )}
        {"agent" in item && <Fact name="Agent">{item.agent}</Fact>}
        {item.kind === "flag" &&
          item.flags.map((flag) => (
            <Fact key={flag.kind} name="Flag">
              {flag.kind === "silent"
                ? `No report since ${flag.since}`
                : `Fix round ${flag.round} on ${flag.step}`}
            </Fact>
          ))}
        {(item.kind === "go" || item.kind === "flag") && item.basis && (
          <Fact name="Basis">{item.basis}</Fact>
        )}
      </dl>
      <AnswerPanel key={item.at + item.question} item={item} held={held} />
    </article>
  );
}
