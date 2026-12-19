<script lang="ts">
  import { onMount, tick } from "svelte";
  import { createHandTracker, type Handedness, type HandTrackingStatus } from "$lib/handTracking";

  export type QuizOption = { id: string; label: string };
  export type QuizQuestion = {
    id: string;
    question: string;
    correctAnswerId: string;
    options: QuizOption[];
  };
  type SelectedItem = { kind: "question" | "answer"; id: string };
  type Link = { questionId: string; answerId: string };
  type Point = { x: number; y: number };
  type Props = {
    questions: QuizQuestion[];
    onResult?: (perfect: boolean) => void;
  };

  let { questions, onResult }: Props = $props();
  let board = $state<HTMLElement>();
  let matchingBoard = $state<HTMLElement>();
  let video = $state<HTMLVideoElement>();
  let processingCanvas = $state<HTMLCanvasElement>();
  let cameraStatus = $state<HandTrackingStatus>("loading");
  let cameraMessage = $state("Loading camera and hand tracking.");
  let cursor = $state<Point | null>(null);
  let leftCursor = $state<Point | null>(null);
  let selected = $state<SelectedItem | null>(null);
  let links = $state<Link[]>([]);
  let hoveredItem = $state<string | null>(null);
  let hoveredItems = $state<Record<Handedness, string | null>>({ left: null, right: null });
  let hoveredLine = $state<string | null>(null);
  let resultByQuestion = $state<Record<string, "correct" | "incorrect">>({});
  let resultMessage = $state("");
  let perfectResult = $state(false);
  let lineGeometry = $state<Record<string, { start: Point; end: Point }>>({});
  let pendingLine = $state<{ start: Point; end: Point } | null>(null);
  let itemRefs = $state<Record<string, HTMLElement | undefined>>({});
  let tracker: ReturnType<typeof createHandTracker> | null = null;
  let pendingQuestionPinch = $state<{ id: string; time: number } | null>(null);
  let pendingAnswerPinch = $state<{ id: string; time: number } | null>(null);

  const canUseFallback = $derived(cameraStatus === "denied" || cameraStatus === "error");
  const canMatch = $derived(cameraStatus === "tracking" || canUseFallback);
  const allLinked = $derived(links.length === questions.length);
  const itemKey = (kind: "question" | "answer", id: string) => `${kind}:${id}`;
  const questionById = (id: string) => questions.find((question) => question.id === id);
  const answerById = (id: string) =>
    questions.flatMap((question) => question.options).find((answer) => answer.id === id);
  const matchingAnswers = $derived(
    questions
      .slice()
      .reverse()
      .flatMap((question) => question.options.filter((answer) => answer.id === question.correctAnswerId)),
  );
  const answerQuestionId = (answerId: string) =>
    questions.find((question) => question.options.some((answer) => answer.id === answerId))?.id;

  function setStatus(status: HandTrackingStatus, message: string) {
    cameraStatus = status;
    cameraMessage = message;
    if (status === "error" || status === "denied") {
      cursor = null;
      leftCursor = null;
    }
  }

  function setRef(key: string, element: HTMLElement | null) {
    if (element) itemRefs[key] = element;
    else delete itemRefs[key];
  }

  function pointForItem(kind: "question" | "answer", id: string): Point | null {
    const element = itemRefs[itemKey(kind, id)];
    if (!element || !matchingBoard) return null;
    const boardRect = matchingBoard.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left - boardRect.left + rect.width / 2,
      y: rect.top - boardRect.top + rect.height / 2,
    };
  }

  function updateGeometry() {
    const next: Record<string, { start: Point; end: Point }> = {};
    for (const link of links) {
      const start = pointForItem("question", link.questionId);
      const end = pointForItem("answer", link.answerId);
      if (start && end) next[`${link.questionId}:${link.answerId}`] = { start, end };
    }
    lineGeometry = next;
    if (selected && cursor && board && matchingBoard) {
      const start = pointForItem(selected.kind, selected.id);
      const boardRect = board.getBoundingClientRect();
      const matchingBoardRect = matchingBoard.getBoundingClientRect();
      const offset = {
        x: matchingBoardRect.left - boardRect.left,
        y: matchingBoardRect.top - boardRect.top,
      };
      pendingLine = start
        ? { start, end: { x: cursor.x - offset.x, y: cursor.y - offset.y } }
        : null;
    } else pendingLine = null;
  }

  function clearResultForQuestion(questionId: string) {
    if (!resultByQuestion[questionId]) return;
    const next = { ...resultByQuestion };
    delete next[questionId];
    resultByQuestion = next;
    resultMessage = "";
    perfectResult = false;
    onResult?.(false);
  }

  function removeLinksFor(questionId: string, answerId: string) {
    links = links.filter(
      (link) => link.questionId !== questionId && link.answerId !== answerId,
    );
  }

  function connect(questionId: string, answerId: string) {
    const previous = links.find((link) => link.questionId === questionId);
    const previousQuestion = answerQuestionId(answerId);
    removeLinksFor(questionId, answerId);
    links = [...links, { questionId, answerId }];
    clearResultForQuestion(questionId);
    if (previous && previous.answerId !== answerId) clearResultForQuestion(questionId);
    if (previousQuestion && previousQuestion !== questionId) clearResultForQuestion(previousQuestion);
    selected = null;
    hoveredLine = null;
    void tick().then(updateGeometry);
  }

  function activateItem(kind: "question" | "answer", id: string) {
    if (!canMatch) return;
    const current = selected;
    if (current?.kind === kind && current.id === id) {
      selected = null;
      pendingLine = null;
      return;
    }
    if (!current) {
      selected = { kind, id };
      void tick().then(updateGeometry);
      return;
    }
    if (current.kind === kind) {
      selected = { kind, id };
      void tick().then(updateGeometry);
      return;
    }
    const questionId = kind === "question" ? id : current.id;
    const answerId = kind === "answer" ? id : current.id;
    connect(questionId, answerId);
  }

  function itemFromPoint(point: Point): { kind: "question" | "answer"; id: string } | null {
    if (!board) return null;
    const boardRect = board.getBoundingClientRect();
    const element = document.elementFromPoint(boardRect.left + point.x, boardRect.top + point.y);
    const item = element?.closest<HTMLElement>("[data-quiz-item]");
    if (!item) return null;
    const [kind, id] = (item.dataset.quizItem ?? "").split(":");
    return kind === "question" || kind === "answer" ? { kind, id } : null;
  }

  function lineFromPoint(point: Point): string | null {
    if (!board) return null;
    const boardRect = board.getBoundingClientRect();
    const element = document.elementFromPoint(boardRect.left + point.x, boardRect.top + point.y);
    return element?.closest<HTMLElement>("[data-quiz-line]")?.dataset.quizLine ?? null;
  }

  function isHandHoverTarget(hand: Handedness, item: { kind: "question" | "answer"; id: string } | null) {
    if (!item) return false;
    return hand === "left" ? item.kind === "question" : item.kind === "answer";
  }

  function updateCursor(hand: Handedness, point: Point | null) {
    if (hand === "left") leftCursor = point;
    else cursor = point;
    const item = point ? itemFromPoint(point) : null;
    const hoverTarget = isHandHoverTarget(hand, item) ? item : null;
    hoveredItems = { ...hoveredItems, [hand]: hoverTarget ? itemKey(hoverTarget.kind, hoverTarget.id) : null };
    const activeCursor = cursor ?? leftCursor;
    if (!activeCursor) {
      hoveredItem = null;
      hoveredLine = null;
      return;
    }
    const activeItem = itemFromPoint(activeCursor);
    const activeHand = cursor ? "right" : "left";
    const activeHoverTarget = isHandHoverTarget(activeHand, activeItem) ? activeItem : null;
    hoveredItem = activeHoverTarget ? itemKey(activeHoverTarget.kind, activeHoverTarget.id) : null;
    hoveredLine = activeHoverTarget ? null : lineFromPoint(activeCursor);
    void tick().then(updateGeometry);
  }

  function cutLine(lineId: string) {
    const [questionId] = lineId.split(":");
    links = links.filter((link) => `${link.questionId}:${link.answerId}` !== lineId);
    hoveredLine = null;
    clearResultForQuestion(questionId);
    void tick().then(updateGeometry);
  }

  function handleHandPinch(hand: Handedness, point: Point) {
    if (!canMatch) return;
    const item = itemFromPoint(point);
    if (!item) return;
    const selectionTime = performance.now();
    if (item.kind === "question") {
      pendingQuestionPinch = { id: item.id, time: selectionTime };
    } else {
      pendingAnswerPinch = { id: item.id, time: selectionTime };
    }
    if (pendingQuestionPinch && pendingAnswerPinch) {
      const question = questionById(pendingQuestionPinch.id);
      if (question?.correctAnswerId === pendingAnswerPinch.id) {
        connect(pendingQuestionPinch.id, pendingAnswerPinch.id);
      }
      pendingQuestionPinch = null;
      pendingAnswerPinch = null;
    }
  }
  function handleItemKeydown(event: KeyboardEvent, kind: "question" | "answer", id: string) {
    if (event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    if (canUseFallback) activateItem(kind, id);
  }

  function checkAnswers() {
    if (!allLinked) return;
    const next: Record<string, "correct" | "incorrect"> = {};
    for (const question of questions) {
      const link = links.find((candidate) => candidate.questionId === question.id);
      next[question.id] = link?.answerId === question.correctAnswerId ? "correct" : "incorrect";
    }
    resultByQuestion = next;
    perfectResult = Object.values(next).every((result) => result === "correct");
    resultMessage = perfectResult
      ? "All questions correct. Press Space to move onto exploration"
      : "One or more questions incorrect.";
    onResult?.(perfectResult);
  }

  function resetOnRetry() {
    resultMessage = "";
    perfectResult = false;
    resultByQuestion = {};
    onResult?.(false);
  }

  onMount(() => {
    if (!video || !processingCanvas || !board) return;
    tracker = createHandTracker(video, processingCanvas, board, {
      onStatus: setStatus,
      onCursor: updateCursor,
      onPinch: handleHandPinch,
    });
    tracker.start().catch(() => undefined);
    const resizeObserver = new ResizeObserver(() => updateGeometry());
    resizeObserver.observe(board);
    return () => {
      resizeObserver.disconnect();
      tracker?.stop();
      tracker = null;
    };
  });

  $effect(() => {
    links;
    selected;
    cursor;
    void tick().then(updateGeometry);
  });
</script>

<div class="quiz-matching" bind:this={board}>
  <video class="camera-preview" bind:this={video} autoplay muted playsinline aria-label="Camera preview"></video>
  <canvas class="processing-canvas" bind:this={processingCanvas} aria-hidden="true"></canvas>

  <div class="quiz-camera-status" aria-live="polite">
    <span class:status-error={cameraStatus === "error" || cameraStatus === "denied"}>{cameraMessage}</span>
  </div>

  <div class="matching-board" bind:this={matchingBoard}>
    <svg class="connection-layer" aria-hidden="true" viewBox={`0 0 ${matchingBoard?.clientWidth ?? 1} ${matchingBoard?.clientHeight ?? 1}`} preserveAspectRatio="none">
      {#each links as link (link.questionId + ":" + link.answerId)}
        {@const lineId = `${link.questionId}:${link.answerId}`}
        {@const geometry = lineGeometry[lineId]}
        {#if geometry}
          <line
            class:cut-line={hoveredLine === lineId}
            class:incorrect-line={resultByQuestion[link.questionId] === "incorrect"}
            data-quiz-line={lineId}
            role="button"
            aria-label="Cut connection"
            tabindex="0"
            onclick={() => canUseFallback && cutLine(lineId)}
            onkeydown={(event) => { if (event.key === " ") { event.preventDefault(); cutLine(lineId); } }}
            x1={geometry.start.x}
            y1={geometry.start.y}
            x2={geometry.end.x}
            y2={geometry.end.y}
            stroke="#f97316"
            stroke-width="0.35rem"
            stroke-linecap="round"
            opacity={hoveredLine === lineId ? 0.12 : 0.8}
            onmouseenter={() => (hoveredLine = lineId)}
            onmouseleave={() => (hoveredLine = null)}
          />
          <line
            class="line-hit-target"
            data-quiz-line={lineId}
            role="button"
            aria-label="Cut connection"
            tabindex="0"
            onclick={() => canUseFallback && cutLine(lineId)}
            onkeydown={(event) => { if (event.key === " ") { event.preventDefault(); cutLine(lineId); } }}
            x1={geometry.start.x}
            y1={geometry.start.y}
            x2={geometry.end.x}
            y2={geometry.end.y}
            onmouseenter={() => (hoveredLine = lineId)}
            onmouseleave={() => (hoveredLine = null)}
          />
        {/if}
      {/each}
      {#if pendingLine}
        <line class="pending-line" x1={pendingLine.start.x} y1={pendingLine.start.y} x2={pendingLine.end.x} y2={pendingLine.end.y} />
      {/if}
    </svg>

    <section class="matching-column questions-column" aria-labelledby="questions-heading">
      <h2 id="questions-heading">Questions</h2>
      {#each questions as question (question.id)}
        {@const key = itemKey("question", question.id)}
        <button
          class="matching-item"
          class:hovered={hoveredItem === key}
          class:left-hovered={hoveredItems.left === key}
          class:right-hovered={hoveredItems.right === key}
          class:selected={selected?.kind === "question" && selected.id === question.id}
          class:camera-selected={pendingQuestionPinch?.id === question.id}
          class:connected={links.some((link) => link.questionId === question.id)}
          class:correct={resultByQuestion[question.id] === "correct"}
          class:incorrect={resultByQuestion[question.id] === "incorrect"}
          data-quiz-item={`question:${question.id}`}
          bind:this={itemRefs[key]}
          disabled={!canUseFallback}
          aria-pressed={selected?.kind === "question" && selected.id === question.id}
          onclick={() => activateItem("question", question.id)}
          onkeydown={(event) => handleItemKeydown(event, "question", question.id)}
        >
          {question.question}
        </button>
      {/each}
    </section>

    <section class="matching-column answers-column" aria-labelledby="answers-heading">
      <h2 id="answers-heading">Answers</h2>
      {#each matchingAnswers as answer (answer.id)}
        {@const key = itemKey("answer", answer.id)}
        <button
          class="matching-item"
          class:hovered={hoveredItem === key}
          class:left-hovered={hoveredItems.left === key}
          class:right-hovered={hoveredItems.right === key}
          class:selected={selected?.kind === "answer" && selected.id === answer.id}
          class:camera-selected={pendingAnswerPinch?.id === answer.id}
          class:connected={links.some((link) => link.answerId === answer.id)}
          data-quiz-item={`answer:${answer.id}`}
          bind:this={itemRefs[key]}
          disabled={!canUseFallback}
          aria-pressed={selected?.kind === "answer" && selected.id === answer.id}
          onclick={() => activateItem("answer", answer.id)}
          onkeydown={(event) => handleItemKeydown(event, "answer", answer.id)}
        >
          {answer.label}
        </button>
      {/each}
    </section>

    {#if hoveredLine}
      <span class="cut-label" style={`left: ${(cursor?.x ?? 0) + 0.75}rem; top: ${(cursor?.y ?? 0) - 1.5}rem;`}>Cut</span>
    {/if}
  </div>

  {#if leftCursor}
    <span class="hand-cursor left-hand-cursor" style={`left: ${leftCursor.x}px; top: ${leftCursor.y}px;`} aria-hidden="true"></span>
  {/if}
  {#if cursor}
    <span class="hand-cursor right-hand-cursor" style={`left: ${cursor.x}px; top: ${cursor.y}px;`} aria-hidden="true"></span>
  {/if}

  {#if resultMessage}
    <div class="quiz-result-bubble" class:success={perfectResult} aria-live="assertive">
      <span>{perfectResult ? "All questions correct." : resultMessage}</span>
      {#if perfectResult}<span>Press <kbd>Space</kbd> to move onto exploration</span>{/if}
    </div>
  {/if}

  <div class="quiz-actions">
    <button class="quiz-action" disabled={!allLinked} onclick={checkAnswers} onkeydown={(event) => event.stopPropagation()}>Check answers</button>
    <button class="quiz-action secondary" onclick={() => { resetOnRetry(); tracker?.start().catch(() => undefined); }} onkeydown={(event) => event.stopPropagation()}>Retry Camera</button>
  </div>

  <p class="quiz-return">Press <kbd>Space</kbd> to return to the character world.</p>
</div>

<style>
  .quiz-matching { position: relative; box-sizing: border-box; width: min(100%, 76rem); min-height: 34rem; padding: 1rem 1.25rem 5rem; color: #0f172a; }
  .camera-preview { position: fixed; z-index: 20; top: 1rem; right: 1rem; width: 15rem; height: 9rem; background: #0f172a; object-fit: cover; }
  .processing-canvas { display: none; }
  .quiz-camera-status { position: fixed; z-index: 21; top: 10.3rem; right: 1rem; max-width: 15rem; color: #64748b; font-size: .7rem; text-align: right; }
  .status-error { color: #b91c1c; }
  .matching-board { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(2rem, 6vw, 6rem); width: 100%; min-height: 26rem; }
  .matching-column { position: relative; z-index: 2; display: grid; align-content: start; gap: 1.75rem; }
  .matching-column h2 { margin: 0 0 .2rem; color: #f97316; font-size: .85rem; text-transform: uppercase; letter-spacing: .08em; }
  .matching-item { width: 100%; min-height: 2.65rem; padding: .45rem .65rem; border: 2px solid #cbd5e1; border-radius: .5rem; background: #fff; color: #334155; font: inherit; font-size: .82rem; line-height: 1.18; text-align: left; cursor: not-allowed; transition: background 140ms ease, border-color 140ms ease, color 140ms ease; }
  .matching-item:enabled { cursor: pointer; }
  .matching-item:hover, .matching-item.hovered, .matching-item.selected, .matching-item.connected { border-color: #f97316; background: #ffedd5; }
  .matching-item.left-hovered { border-color: #f97316; background: #ffedd5; }
  .matching-item.right-hovered { border-color: #2563eb; background: #dbeafe; }
  .questions-column .matching-item, .answers-column .matching-item { min-height: 4rem; }
  .matching-item.selected, .matching-item.camera-selected { border-width: .3rem; box-shadow: 0 0 0 .18rem #fdba7444; }
  .matching-item.correct { color: #15803d !important; }
  .matching-item.incorrect { border-color: #fca5a5; color: #b91c1c !important; }
  .connection-layer { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: auto; }
  .connection-layer line { pointer-events: none; }
  .connection-layer .line-hit-target { pointer-events: stroke; stroke: transparent; stroke-width: 1.2rem; cursor: pointer; }
  .connection-layer .pending-line { display: block; stroke: #f97316; stroke-width: .2rem; stroke-dasharray: .45rem .3rem; opacity: .75; pointer-events: none; }
  .cut-line { stroke-dasharray: .55rem .4rem; }
  .line-hit-target:hover + line { opacity: .12; }
  .hand-cursor { position: absolute; z-index: 10; width: 2.2rem; height: 2.2rem; border: .2rem solid #f97316; border-radius: 50%; transform: translate(-50%, -50%); pointer-events: none; box-shadow: 0 0 0 .15rem #fff8; }
  .left-hand-cursor { border-color: #f97316; }
  .right-hand-cursor { border-color: #2563eb; }
  .cut-label { position: absolute; z-index: 11; padding: .2rem .35rem; border-radius: .25rem; background: #fff; color: #c2410c; font-size: .75rem; font-weight: 700; pointer-events: none; }
  .quiz-result-bubble { position: fixed; z-index: 18; left: clamp(1rem, 12vw, 10rem); bottom: 5.5rem; display: grid; gap: .35rem; width: min(30rem, 58vw); padding: 1rem 1.2rem; border: .2rem solid #475569; border-radius: 1rem; background: #fff; box-shadow: .35rem .35rem #000; color: #111827; font-size: .85rem; line-height: 1.5; }
  .quiz-result-bubble::after { content: ""; position: absolute; left: 2rem; bottom: -.85rem; border: .85rem solid transparent; border-top-color: #475569; border-bottom: 0; }
  .quiz-result-bubble.success { border-color: #15803d; }
  .quiz-actions { position: fixed; z-index: 22; right: 1rem; bottom: 1rem; display: flex; gap: .6rem; }
  .quiz-action { padding: .65rem .9rem; border: 0; border-radius: .45rem; background: #f97316; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .quiz-action.secondary { background: #fff; border: 2px solid #f97316; color: #c2410c; }
  .quiz-action:disabled { background: #cbd5e1; border-color: #cbd5e1; color: #64748b; cursor: not-allowed; }
  .quiz-return { position: fixed; right: 1rem; bottom: 4.7rem; margin: 0; color: #64748b; font-size: .8rem; }
  kbd { display: inline-block; min-width: 1.1rem; padding: .1rem .3rem; border: 1px solid #94a3b8; border-bottom-width: 2px; border-radius: .25rem; background: #f8fafc; color: #334155; text-align: center; }
  @media (max-width: 700px) { .matching-board { grid-template-columns: 1fr; gap: 1rem; } .connection-layer { min-height: 40rem; } .quiz-result-bubble { left: 1rem; width: calc(100% - 2rem); } .quiz-actions { left: 1rem; right: 1rem; } .quiz-action { flex: 1; } }
</style>








