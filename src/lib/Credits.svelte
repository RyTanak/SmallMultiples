<script lang="ts">
  import { onMount } from "svelte";

  type Props = {
    onComplete?: () => void;
    onFinalPause?: () => void;
  };

  let { onComplete, onFinalPause }: Props = $props();
  let creditsRoot = $state<HTMLElement>();
  let creditsTrack = $state<HTMLElement>();
  let title = $state<HTMLElement>();
  let closingSentence = $state<HTMLElement>();
  let reducedMotion = $state(false);
  let offsets = $state({ title: "0px", closing: "0px" });
  let completionTimer: number | null = null;
  let fallbackCompletionTimer: number | null = null;
  let completionStarted = false;

  const updateOffsets = () => {
    if (!creditsTrack || !title || !closingSentence) return;

    offsets = {
      title: `-${title.offsetTop + title.offsetHeight / 2}px`,
      closing: `-${closingSentence.offsetTop + closingSentence.offsetHeight / 2}px`,
    };
  };

  const completeAfterScroll = () => {
    if (completionStarted) return;
    completionStarted = true;
    onFinalPause?.();
    completionTimer = window.setTimeout(() => onComplete?.(), 1000);
  };

  const handleAnimationEnd = (event: AnimationEvent) => {
    if (event.animationName !== "credits-scroll") return;
    completeAfterScroll();
  };

  onMount(() => {
    creditsRoot?.focus();
    updateOffsets();

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = motionQuery.matches;
    fallbackCompletionTimer = window.setTimeout(
      completeAfterScroll,
      reducedMotion ? 38000 : 32000,
    );
    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
    };
    motionQuery.addEventListener("change", handleMotionChange);

    const resizeObserver = new ResizeObserver(updateOffsets);
    if (creditsRoot) resizeObserver.observe(creditsRoot);
    if (creditsTrack) resizeObserver.observe(creditsTrack);

    return () => {
      if (completionTimer !== null) window.clearTimeout(completionTimer);
      if (fallbackCompletionTimer !== null) {
        window.clearTimeout(fallbackCompletionTimer);
      }
      motionQuery.removeEventListener("change", handleMotionChange);
      resizeObserver.disconnect();
    };
  });
</script>

<section
  class="credits-screen"
  class:reduced-motion={reducedMotion}
  bind:this={creditsRoot}
  tabindex="-1"
  aria-label="The Pixelation Age acknowledgements"
  aria-live="polite"
>
  <p class="credits-skip-instruction">Press <kbd>Space</kbd> to Skip</p>

  <div
    class="credits-track"
    bind:this={creditsTrack}
    style={`--title-offset: ${offsets.title}; --closing-offset: ${offsets.closing}`}
    onanimationend={handleAnimationEnd}
  >
    <h1 class="credits-title" bind:this={title}>The Pixelation Age</h1>
    <p class="credits-byline">by Team Small Multiples</p>

    <section class="credits-block contributor-block">
      <h2>Eric Xiao</h2>
      <p>Glyphs<br />Map<br />Camera<br />Quiz<br />Animations</p>
    </section>

    <section class="credits-block contributor-block">
      <h2>Carl Gross</h2>
      <p>
        Parallel coords<br />Price bands<br />Genre split<br />Repeated success<br />Exploration<br />Base movement<br />NPC interaction<br />Animations
      </p>
    </section>

    <section class="credits-block contributor-block">
      <h2>Ryota Tanaka</h2>
      <p>Hexbin/Scatterplot<br />Heatmap<br />Some quiz questions<br />Animations</p>
    </section>

    <section class="credits-block">
      <h2>Dataset</h2>
      <p>Steam Games Dataset 2025 by Artemiy Ermilov</p>
    </section>

    <section class="credits-block">
      <h2>Sprites</h2>
      <p>
        Free Pixel Dinosaur Sprites by reodesuxz<br />Tiny Biomes: Dessert by Aldrin572<br />Free Sky Backgrounds by Free Game Assets Team<br />Sun Wearing Sunglasses by Aisiiyan
      </p>
    </section>

    <section class="credits-block">
      <h2>A special thanks to...</h2>
      <p>Our classmates<br />TA Marko Krstulovic<br />Professor Qianwen Wang</p>
    </section>

    <p class="credits-closing" bind:this={closingSentence}>
      for your feedback and encouragement.
    </p>
  </div>
</section>

<style>
  .credits-screen {
    position: fixed;
    inset: 0;
    z-index: 100;
    overflow: hidden;
    background: #000;
    color: #fff;
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    outline: none;
  }

  .credits-screen .credits-skip-instruction,
  .credits-screen .credits-track,
  .credits-screen .credits-track h1,
  .credits-screen .credits-track h2,
  .credits-screen .credits-track p {
    color: #fff !important;
  }

  .credits-skip-instruction {
    position: fixed;
    top: 1rem;
    left: 1rem;
    z-index: 2;
    margin: 0;
    color: #fff;
    font-size: clamp(0.8rem, 1.1vw, 1rem);
  }

  .credits-screen kbd {
    display: inline-block;
    min-width: 1.1rem;
    padding: 0.1rem 0.3rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.25rem;
    background: #f8fafc;
    color: #334155;
    text-align: center;
    font: inherit;
    font-size: 0.85em;
    font-weight: 600;
  }

  .credits-track {
    position: absolute;
    top: 50%;
    left: 50%;
    width: min(90vw, 58rem);
    padding: 3rem 0;
    text-align: center;
    transform: translate(-50%, var(--title-offset));
    opacity: 0;
    animation:
      credits-scroll 24s linear 7s both,
      credits-appear 1ms linear 4s forwards;
    will-change: transform;
  }

  .credits-title {
    margin: 0;
    font-size: clamp(2.2rem, 5vw, 5rem);
    font-weight: 700;
    line-height: 1.05;
    white-space: nowrap;
  }

  .credits-byline {
    margin: 2.25rem 0 0;
    font-size: clamp(1rem, 1.7vw, 1.45rem);
    line-height: 1.35;
    opacity: 0;
    animation: credits-byline-reveal 1ms linear 5s forwards;
  }

  .credits-byline + .credits-block {
    margin-top: 100vh;
  }

  .credits-block {
    margin-top: 7rem;
  }

  .credits-block h2 {
    margin: 0 0 1.2rem;
    font-size: clamp(1.15rem, 2vw, 1.7rem);
    font-weight: 700;
    line-height: 1.2;
  }

  .credits-block p,
  .credits-closing {
    margin: 0;
    font-size: clamp(0.95rem, 1.5vw, 1.25rem);
    line-height: 1.55;
  }

  .credits-closing {
    margin-top: 100vh;
  }

  .credits-screen.reduced-motion .credits-track {
    animation-name: credits-scroll, credits-fade, credits-appear;
    animation-duration: 30s, 30s, 1ms;
    animation-delay: 7s, 7s, 4s;
  }

  @keyframes credits-scroll {
    from {
      transform: translate(-50%, var(--title-offset));
    }
    to {
      transform: translate(-50%, var(--closing-offset));
    }
  }

  @keyframes credits-byline-reveal {
    to {
      opacity: 1;
    }
  }

  @keyframes credits-appear {
    to {
      opacity: 1;
    }
  }

  @keyframes credits-fade {
    0%,
    100% {
      opacity: 0.7;
    }
    50% {
      opacity: 1;
    }
  }

  @media (max-width: 700px) {
    .credits-track {
      width: min(88vw, 58rem);
    }

    .credits-block {
      margin-top: 5rem;
    }

    .credits-closing {
      margin-top: 100vh;
    }
  }
</style>
