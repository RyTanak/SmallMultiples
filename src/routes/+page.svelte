<script lang="ts">
  import * as d3 from "d3";
  import { onMount } from "svelte";
  import { asset } from "$app/paths";
  import Bar from "$lib/RyotaVis/Bar.svelte";
  import Bump from "$lib/RyotaVis/Bump.svelte";
  import Heatmap from "$lib/RyotaVis/Heatmap.svelte";
  import GPHeatmap from "$lib/RyotaVis/GPHeatmap.svelte";
  import PLPScatter from "$lib/RyotaVis/PLPScatter.svelte";
  import Ridgeline from "$lib/CarlVis/Ridgeline.svelte";
  import ParallelCoords from "$lib/CarlVis/ParallelCoords.svelte";
  import SplitGenreReviews from "$lib/CarlVis/SplitGenreReviews.svelte";
  import PriceTrend from "$lib/CarlVis/PriceTrend.svelte";
  import DeveloperSuccess from "$lib/CarlVis/DeveloperSuccess.svelte";
  import Glyphs from "$lib/EricVis/Glyphs.svelte";
  import type { SteamGame } from "../types";

  let games: SteamGame[] = $state.raw([]);
  let loading = $state(true);
  let loadError = $state("");
  let worldContainer = $state<HTMLElement>();
  let playerPosition = $state(80);
  let activeVisualization = $state<number | null>(null);
  let visitedNpcs = $state<boolean[]>([]);

  const npcPositions = [440, 860, 1280, 1700, 2120, 2540, 2960];
  const visualizationTitles = [
    "Parallel coordinates",
    "Price, playtime, and reviews",
    "Price trends",
    "Genre and platform heatmap",
    "Genre review sentiment",
    "Developer success",
    "Game glyphs",
  ];
  const PLAYER_SPEED = 240;
  const WORLD_MAX_POSITION = 3160;
  const COLLISION_DISTANCE = 52;

  const centerWorldOnPlayer = () => {
    requestAnimationFrame(() => {
      const container = worldContainer;
      if (!container) return;

      container.scrollTo({
        left: Math.max(0, playerPosition - (container.clientWidth / 2)),
        behavior: "auto",
      });
    });
  };

  const parseList = (value: string | undefined) =>
    value
      ?.split(",")
      .map((item) => item.trim())
      .filter(Boolean) ?? [];

  const parseBoolean = (value: string | undefined) =>
    value?.toLowerCase() === "true";

  const parseNumber = (value: string | undefined) => {
    if (!value?.trim()) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const parseRequiredNumber = (value: string | undefined) =>
    parseNumber(value) ?? 0;

  const parseDate = (value: string | undefined) => {
    if (!value?.trim()) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };

  onMount(() => {
    const heldKeys = new Set<string>();
    let animationFrame: number | null = null;
    let previousTimestamp: number | null = null;

    const stopMovement = () => {
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      animationFrame = null;
      previousTimestamp = null;
    };

    const movePlayer = (timestamp: number) => {
      if (activeVisualization !== null || heldKeys.size === 0) {
        stopMovement();
        return;
      }

      const elapsedSeconds = previousTimestamp === null
        ? 0
        : Math.min((timestamp - previousTimestamp) / 1000, 0.05);
      previousTimestamp = timestamp;
      const direction = heldKeys.has("d") ? 1 : -1;
      const nextPosition = Math.max(
        40,
        Math.min(playerPosition + direction * PLAYER_SPEED * elapsedSeconds, WORLD_MAX_POSITION)
      );
      playerPosition = nextPosition;

      const reachedNpc = npcPositions.findIndex(
        (npcPosition) => Math.abs(npcPosition - nextPosition) <= COLLISION_DISTANCE
      );
      if (reachedNpc !== -1 && !visitedNpcs[reachedNpc]) {
        visitedNpcs[reachedNpc] = true;
        activeVisualization = reachedNpc;
        stopMovement();
        return;
      }

      worldContainer?.scrollTo({
        left: Math.max(0, nextPosition - (worldContainer.clientWidth / 2)),
        behavior: "auto",
      });
      animationFrame = requestAnimationFrame(movePlayer);
    };

    const startMovement = () => {
      if (animationFrame === null) animationFrame = requestAnimationFrame(movePlayer);
    };

    const handleKeydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target?.isContentEditable ||
        target?.tagName === "INPUT" ||
        target?.tagName === "SELECT" ||
        target?.tagName === "TEXTAREA";

      if (isEditable) return;

      const key = event.key.toLowerCase();
      if (key === " " || key === "spacebar") {
        if (activeVisualization !== null) {
          event.preventDefault();
          activeVisualization = null;
          centerWorldOnPlayer();
        }
        return;
      }

      if (activeVisualization !== null) return;

      const nearbyNpc = npcPositions.findIndex(
        (npcPosition) => Math.abs(npcPosition - playerPosition) <= COLLISION_DISTANCE
      );
      if (key === "e") {
        if (nearbyNpc !== -1) {
          event.preventDefault();
          activeVisualization = nearbyNpc;
        }
        return;
      }

      if (key !== "a" && key !== "d") return;

      event.preventDefault();
      heldKeys.delete(key === "a" ? "d" : "a");
      heldKeys.add(key);
      startMovement();
    };

    const handleKeyup = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key !== "a" && key !== "d") return;
      heldKeys.delete(key);
      if (heldKeys.size === 0) stopMovement();
    };

    const handleWindowBlur = () => {
      heldKeys.clear();
      stopMovement();
    };

    window.addEventListener("keydown", handleKeydown);
    window.addEventListener("keyup", handleKeyup);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      stopMovement();
      window.removeEventListener("keydown", handleKeydown);
      window.removeEventListener("keyup", handleKeyup);
      window.removeEventListener("blur", handleWindowBlur);
    };
  });

  onMount(async () => {
    try {
      // Generated from games_march2025_cleaned.csv by scripts/prepare_march2025.py.
      games = (await d3.csv(asset("/games_march2025_visualizations.csv"), (row) => ({
        app_id: parseRequiredNumber(row.app_id),
        name: row.name ?? "Unnamed game",
        release_date: parseDate(row.release_date),
        coming_soon: parseBoolean(row.coming_soon),
        price_usd: parseRequiredNumber(row.price_usd),
        is_free: parseBoolean(row.is_free),
        discount_pct: parseRequiredNumber(row.discount_pct),
        developer: row.developer ?? "Unknown developer",
        publisher: row.publisher ?? "Unknown publisher",
        genres: parseList(row.genres),
        categories: parseList(row.categories),
        tags: parseList(row.tags),
        platforms_win: parseBoolean(row.platforms_win),
        platforms_mac: parseBoolean(row.platforms_mac),
        platforms_linux: parseBoolean(row.platforms_linux),
        metacritic_score: parseNumber(row.metacritic_score),
        recommendations: parseRequiredNumber(row.recommendations),
        positive_reviews: parseRequiredNumber(row.positive_reviews),
        negative_reviews: parseRequiredNumber(row.negative_reviews),
        estimated_owners: row.estimated_owners ?? "",
        avg_playtime_forever: parseRequiredNumber(row.avg_playtime_forever),
        avg_playtime_2weeks: parseRequiredNumber(row.avg_playtime_2weeks),
        median_playtime: parseRequiredNumber(row.median_playtime),
        peak_ccu: parseRequiredNumber(row.peak_ccu),
        required_age: parseRequiredNumber(row.required_age),
        dlc_count: parseRequiredNumber(row.dlc_count),
        achievements: parseRequiredNumber(row.achievements),
        short_description: row.short_description ?? "",
        header_image: row.header_image ?? "",
        price_no_sales: parseRequiredNumber(row.price_no_sales),
      }))) as SteamGame[];
    } catch (error) {
      loadError =
        error instanceof Error ? error.message : "Unable to load game data.";
    } finally {
      loading = false;
    }

  });
</script>

<header class="page-header">
  <p>Steam games - March 2025 cleaned dataset</p>
  <p class="keyboard-hint"><kbd>A</kbd> walk left <kbd>D</kbd> walk right <kbd>E</kbd> interact <kbd>Space</kbd> return</p>
</header>
{#if loading}
  <p role="status">Loading game data...</p>
{:else if loadError}
  <p role="alert">Could not load the March 2025 dataset: {loadError}</p>
{:else if activeVisualization !== null}
  <main class="visualization-view" aria-label={visualizationTitles[activeVisualization]}>
    <div class="visualization-heading">
      <p>NPC {activeVisualization + 1} of {visualizationTitles.length}</p>
      <h1>{visualizationTitles[activeVisualization]}</h1>
      <p>Press <kbd>Space</kbd> to return to the character world.</p>
    </div>
    {#if activeVisualization === 0}
      <ParallelCoords {games} />
    {:else if activeVisualization === 1}
      <PLPScatter {games} />
    {:else if activeVisualization === 2}
      <PriceTrend {games} />
    {:else if activeVisualization === 3}
      <GPHeatmap {games} />
    {:else if activeVisualization === 4}
      <SplitGenreReviews {games} />
    {:else if activeVisualization === 5}
      <DeveloperSuccess {games} />
    {:else}
      <Glyphs {games} />
    {/if}
  </main>
{:else}
  <main class="world-view" bind:this={worldContainer} aria-label="Character world">
    <div class="world-track">
      <div class="world-instructions">Walk into each NPC once to discover it. Return and press <kbd>E</kbd> to interact again.</div>
      <div class="ground"></div>
      <div class="player" style={`left: ${playerPosition}px`} aria-label="Player character"></div>
      {#each npcPositions as position, index}
        <div class="npc" class:visited={visitedNpcs[index]} style={`left: ${position}px`} aria-label={`NPC ${index + 1}: ${visualizationTitles[index]}`}>
          <span>{visitedNpcs[index] ? "E" : index + 1}</span>
        </div>
      {/each}
    </div>
  </main>
{/if}

<style>
  :global(html),
  :global(body) {
    margin: 0;
    overflow-x: hidden;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.5rem;
    color: #334155;
  }

  .page-header p,
  .visualization-heading p {
    margin: 0;
  }

  .keyboard-hint,
  .visualization-heading p {
    color: #64748b;
    font-size: 0.875rem;
  }

  kbd {
    display: inline-block;
    min-width: 1.1rem;
    padding: 0.1rem 0.3rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.25rem;
    background: #f8fafc;
    color: #334155;
    text-align: center;
    font: inherit;
    font-size: 0.8em;
    font-weight: 600;
  }

  .world-view {
    height: calc(100vh - 75px);
    overflow-x: auto;
    overflow-y: hidden;
    background: linear-gradient(#dbeafe 0 72%, #bfdbfe 72% 100%);
    scrollbar-width: thin;
  }

  .world-track {
    position: relative;
    width: 3400px;
    min-width: 3400px;
    height: 100%;
  }

  .world-instructions {
    position: absolute;
    top: 2rem;
    left: 50%;
    transform: translateX(-50%);
    color: #1e3a8a;
    font-size: 1.1rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .ground {
    position: absolute;
    right: 0;
    bottom: 18%;
    left: 0;
    height: 0.35rem;
    background: #475569;
  }

  .player,
  .npc {
    position: absolute;
    bottom: calc(18% + 0.35rem);
    width: 5rem;
    height: 5rem;
    transform: translate(-50%, 50%);
    border-radius: 50%;
  }

  .player {
    z-index: 2;
    background: #2563eb;
    box-shadow: 0 0 0 0.35rem #dbeafe, 0 0.35rem 0.5rem #1e3a8a66;
    will-change: left;
  }

  .npc {
    display: grid;
    place-items: center;
    background: #f97316;
    box-shadow: 0 0 0 0.35rem #ffedd5, 0 0.35rem 0.5rem #9a341c66;
    color: #fff;
    font-size: 1.25rem;
    font-weight: 700;
  }

  .npc.visited {
    background: #16a34a;
    box-shadow: 0 0 0 0.35rem #dcfce7, 0 0.35rem 0.5rem #16653466;
  }

  .visualization-view {
    box-sizing: border-box;
    min-height: calc(100vh - 75px);
    padding: 0 1.5rem 2rem;
    overflow-x: hidden;
  }

  .visualization-heading {
    margin-bottom: 1rem;
  }

  .visualization-heading h1 {
    margin: 0.25rem 0;
    color: #0f172a;
    font-size: 1.35rem;
  }

  @media (max-width: 700px) {
    .page-header {
      display: block;
    }

    .keyboard-hint {
      margin-top: 0.5rem !important;
    }

    .npc.visited {
    background: #16a34a;
    box-shadow: 0 0 0 0.35rem #dcfce7, 0 0.35rem 0.5rem #16653466;
  }

  .visualization-view {
      padding-inline: 1rem;
    }
  }
</style>
