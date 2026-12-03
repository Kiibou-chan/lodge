import { ChevronLeft } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { WaitingItem } from "../../api/types.ts";
import { messageTarget } from "../../api/writing.ts";
import { Age } from "../../parts/Age.tsx";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { Linked, Ref } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { stamp } from "../../parts/stamp.ts";
import { person } from "../../state/person.ts";
import { heldDetails, heldKey } from "../../state/waiting.ts";
import { agentName } from "../sessions/states.ts";
import { flagWords } from "../tasks/words.ts";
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
        <h2 class="question">
          <Linked project={item.project} text={first ?? ""} />
        </h2>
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
            <Ref project={item.project} id={item.task.id} title={item.task.title} />
            {item.task.step && <span class="step">{sentence(item.task.step)}</span>}
          </Fact>
        )}
        {item.about && item.about.id !== item.task?.id && (
          <Fact name={item.kind === "part" || item.kind === "proposal" ? "Part" : "About"}>
            <Ref project={item.project} id={item.about.id} title={item.about.title ?? undefined} />
          </Fact>
        )}
        <Fact name={item.kind === "thread" ? "Asked by" : "From"}>{item.by}</Fact>
        {"session" in item && item.session && (
          <Fact name="Session">
            <Ref project={item.project} id={item.session} />
          </Fact>
        )}
        {"agent" in item && <Fact name="Agent">{agentName(item.agent)}</Fact>}
        {item.kind === "flag" &&
          item.flags.map((flag) => (
            <Fact key={flag.kind} name="Flag">
              {flag.kind === "silent" ? `No report since ${stamp(flag.since)}` : flagWords(flag)}
            </Fact>
          ))}
        {(item.kind === "go" || item.kind === "flag") && item.basis && (
          <Fact name="Based on">{item.basis}</Fact>
        )}
      </dl>
      <AnswerPanel key={item.at + item.question} item={item} held={held} />
    </article>
  );
}
