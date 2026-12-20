<script lang="ts">
  import * as d3 from "d3";
  import { onMount, tick } from "svelte";
  import { asset } from "$app/paths";
  import Bar from "$lib/RyotaVis/Bar.svelte";
  import Bump from "$lib/RyotaVis/Bump.svelte";
  import Heatmap from "$lib/RyotaVis/Heatmap.svelte";
  import GPHeatmap from "$lib/RyotaVis/GPHeatmap.svelte";
  import PLPScatter from "$lib/RyotaVis/PLPScatter.svelte";
  import { heatmapGuide, scatterGuide } from "$lib/RyotaVis/chartTutorials";
  import Ridgeline from "$lib/CarlVis/Ridgeline.svelte";
  import ParallelCoords from "$lib/CarlVis/ParallelCoords.svelte";
  import SplitGenreReviews from "$lib/CarlVis/SplitGenreReviews.svelte";
  import PriceTrend from "$lib/CarlVis/PriceTrend.svelte";
  import DeveloperSuccess from "$lib/CarlVis/DeveloperSuccess.svelte";
  import Glyphs from "$lib/EricVis/Glyphs.svelte";
  import Credits from "$lib/Credits.svelte";
  import QuizMatching, { type QuizQuestion } from "$lib/QuizMatching.svelte";
  import type { SteamGame } from "../types";
  const ankylosaurusSprite = asset(
    "/dino_pngs/ankylosaurus/ankylosaurus_green.png",
  );
  const brachiosaurusSprite = asset(
    "/dino_pngs/brachiosaurus/brachiosaurus_orange.png",
  );
  const desertPropsSprite = asset("/dino_pngs/desert/desert_props.png");
  const desertTileset = asset("/dino_pngs/desert/desert_tileset.png");
  const fernSprite = asset("/dino_pngs/nature/fern.png");
  const amberMosquitoSprite = asset(
    "/dino_pngs/fossils/amber_mosquito.png",
  );
  const ammoniteSprite = asset("/dino_pngs/fossils/ammonite.png");
  const boneSprite = asset("/dino_pngs/fossils/bone.png");
  const ribcageSprite = asset("/dino_pngs/fossils/ribcage.png");
  const toothSprite = asset("/dino_pngs/fossils/tooth.png");
  const trexSkullSprite = asset("/dino_pngs/fossils/trex_skull.png");
  const palmTreeSprite = asset("/dino_pngs/nature/palm_tree.png");
  const skyBackground = asset("/dino_pngs/sky/Clouds 1/1.png");
  const parasaurolophusSprite = asset(
    "/dino_pngs/parasaurolophus/parasaurolophus_green.png",
  );
  const raptorSprite = asset("/dino_pngs/raptor/raptor_orange.png");
  const sunSprite = asset("/dino_pngs/sky/sun_sunglasses.png");
  const spinosaurusSprite = asset(
    "/dino_pngs/spinosaurus/spinosaurus_blue.png",
  );
  const stegosaurusSprite = asset(
    "/dino_pngs/stegosaurus/stegosaurus_blue.png",
  );
  const trexSprite = asset("/dino_pngs/trex/trex_green.png");
  const quizSprite = asset("/dino_pngs/trex/trex_blue.png");
  const triceratopsSprite = asset(
    "/dino_pngs/triceratops/triceratops_orange.png",
  );

  let games: SteamGame[] = $state.raw([]);
  let loading = $state(true);
  let loadError = $state("");
  let worldContainer = $state<HTMLElement>();
  let playerPosition = $state(80);
  let worldOffset = $state(0);
  let showIntro = $state(true);
  let transitionPhase = $state<
    | "idle"
    | "pixelating"
    | "revealing"
    | "visualization-dropping"
    | "visualization-arriving"
    | "visualization-exiting"
    | "visualization-pulling"
    | "quiz-dropping"
    | "quiz-arriving"
    | "quiz-exiting"
    | "quiz-pulling"
    | "exploration-dropping"
    | "exploration-arriving"
    | "exploration-exiting"
    | "exploration-pulling"
  >("idle");
  const visualizationTransitionActive = $derived(
    transitionPhase === "visualization-dropping" ||
      transitionPhase === "visualization-exiting",
  );
  let activeVisualization = $state<number | null>(null);
  let worldSpeechBubble = $state<HTMLElement>();
  let transitionBubbleStart = $state({
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  });
  let transitionWorldScrollLeft = $state(0);
  let visualizationBubble = $state<HTMLElement>();
  let visualizationBubbleHeight = $state(0);
  let visualizationDialogueVisible = $state(true);
  let revisitingNpc = $state(false);
  let visualizationMessageIndex = $state(0);
  let chartPhase = $state<"tutorial" | "analysis" | "exploration">("tutorial");
  let analysisIntroVisible = $state(false);
  const chartGuide = $derived(
    activeVisualization === 1
      ? scatterGuide
      : activeVisualization === 3
        ? heatmapGuide
        : undefined,
  );
  const chartSteps = $derived(
    chartPhase === "exploration" ? undefined : chartGuide?.[chartPhase],
  );
  const chartStep = $derived(chartSteps?.[visualizationMessageIndex]);
  const lastChartStep = $derived(
    chartSteps !== undefined &&
      visualizationMessageIndex === chartSteps.length - 1,
  );
  const chartAdvanceLabel = $derived.by(() => {
    if (!lastChartStep) return chartStep?.action ? "Skip step" : "Continue";
    if (chartPhase === "tutorial") return "Continue";
    return activeVisualization === 3
      ? "Explore the heatmap"
      : "Explore the graphs";
  });
  let npc7TutorialFilter = $state<"all" | "indie" | "aaa" | "value">("all");
  let clearGlyphSelectionToken = $state(0);
  let activeQuiz = $state(false);
  let explorationComplete = $state(false);
  let acknowledgementsActive = $state(false);
  let hubReturnTransition = $state(false);
  let creditsFinalPause = $state(false);
  let quizPerfect = $state(false);
  let quizCompleted = $state(false);
  let quizResumePrompt = $state(false);
  let visitedNpcs = $state<boolean[]>([]);
  let interactedNpcs = $state<boolean[]>([]);
  let highestInteractedNpc = $state(-1);
  let explorationVisualization = $state(0);
  let explorationQuery = $state("");
  let explorationSuggestionsVisible = $state(false);
  let explorationGame = $state<SteamGame | null>(null);
  const explorationStats = $derived.by(() => {
    const game = explorationGame;
    if (!game) return [];
    const reviews = game.positive_reviews + game.negative_reviews;
    const reviewCount = { label: "Total reviews", value: reviews.toLocaleString() };
    const positive = {
      label: "Positive reviews",
      value: reviews ? `${((game.positive_reviews / reviews) * 100).toFixed(1)}%` : "No reviews",
    };
    const price = { label: "List price", value: game.price_no_sales === 0 ? "Free" : `$${game.price_no_sales.toFixed(2)}` };
    const playtime = (minutes: number) => minutes < 60 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`;
    const median = { label: "Median playtime", value: playtime(game.median_playtime) };
    const average = { label: "Average playtime", value: playtime(game.avg_playtime_forever) };
    // Match the classification used by each chart.
    const categories = explorationVisualization === 1 || explorationVisualization === 3
      ? game.genres : [...game.genres, ...game.tags];
    const indie = categories.some((tag) => tag.trim().toLowerCase() === "indie");
    const group = { label: "Group", value: indie ? "Indie" : "Non-indie" };
    switch (explorationVisualization) {
      case 0:
        return [price, median, { label: "Primary genre", value: game.genres[0] ?? game.tags[0] ?? "Unknown" }, reviewCount, positive];
      case 1:
        return [group, price, average, reviewCount, positive];
      case 2:
        return [group, { label: "Release year", value: game.release_date?.getFullYear() ?? "Unknown" }, price, reviewCount];
      case 3: {
        const owners = game.estimated_owners.replaceAll(",", "").split("..").map((bound) => bound.trim());
        const range = owners.length === 2 && owners.every((bound) => /^\d+$/.test(bound))
          ? owners.map((bound) => Number(bound).toLocaleString()).join(" – ")
          : game.estimated_owners || "Unknown";
        return [group, price, positive, reviewCount, { label: "Estimated owners", value: range }];
      }
      case 4:
        return [group, reviewCount, { label: "Positive", value: game.positive_reviews.toLocaleString() },
          { label: "Negative", value: game.negative_reviews.toLocaleString() }, positive];
      case 5: {
        const studio = game.developer.trim().toLowerCase();
        const titles = games.filter((title) => title.developer.trim().toLowerCase() === studio);
        return [group, reviewCount, { label: "Games by this studio", value: studio ? titles.length.toLocaleString() : "Unknown" }];
      }
      default:
        return [];
    }
  });
  let explorationSearchError = $state("");
  let explorationSearchNotice = $state("");
  let playerIsWalking = $state(false);
  let playerFacingLeft = $state(false);
  let hubWorldScrollBeforeQuiz = $state(0);
  let focusBeforeQuiz = $state<HTMLElement | null>(null);

  const quizQuestions: QuizQuestion[] = [
    {
      id: "value-comparison",
      question: "How does the Value (playtime per dollar) of indie games compare to AAA games?",
      correctAnswerId: "value-similar",
      options: [
        { id: "value-higher-indie", label: "Indie games provide much higher Value than AAA games" },
        { id: "value-similar", label: "Indie and AAA games provide a similar amount of Value" },
        { id: "value-higher-aaa", label: "AAA games provide much higher Value than indie games" },
        { id: "value-unclear", label: "There is not enough evidence to point to one or the other" },
      ],
    },
    {
      id: "indie-ownership",
      question: "In most indie genres shown in the heatmap, which price range accounts for the largest share of estimated owners?",
      correctAnswerId: "owners-under-20",
      options: [
        { id: "owners-under-20", label: "Paid games under $20" },
        { id: "owners-free", label: "Free games" },
        { id: "owners-over-20", label: "Games priced at $20 or more" },
        { id: "owners-equal", label: "All three price ranges have the same share" },
      ],
    },
    {
      id: "positive-reviews",
      question: "What can we say about the share of positive reviews for indie and non-indie games?",
      correctAnswerId: "reviews-both-high",
      options: [
        { id: "reviews-both-high", label: "Both groups include games with high percentages of positive reviews." },
        { id: "reviews-indie", label: "High percentages of positive reviews are mostly limited to indie games." },
        { id: "reviews-non-indie", label: "High percentages of positive reviews are mostly limited to non-indie games." },
        { id: "reviews-identical", label: "Games within each group receive nearly identical percentages of positive reviews." },
      ],
    },
    {
      id: "common-prices-over-time",
      question: "How did common prices change over time?",
      correctAnswerId: "prices-indie-steady",
      options: [
        { id: "prices-indie-steady", label: "They remained largely the same for indies, but increased substantially for non-indies over the last 10 years." },
        { id: "prices-both-steady", label: "They remained largely the same for both indies and non-indies." },
        { id: "prices-indie-increased", label: "They increased substantially for indies, but remained largely the same for non-indies." },
        { id: "prices-both-increased", label: "They increased substantially for both indies and non-indies." },
      ],
    },
    {
      id: "indie-dominated-genres",
      question: "What genres are dominated by indies?",
      correctAnswerId: "genres-casual-simulation-early-access",
      options: [
        { id: "genres-casual-simulation-early-access", label: "Casual, Simulation, and Early Access." },
        { id: "genres-action-adventure", label: "Action and Adventure." },
        { id: "genres-free-to-play", label: "Free to Play." },
        { id: "genres-rpg-strategy", label: "RPG and Strategy." },
      ],
    },
  ];
  const baseNpcPositions = [440, 860, 1280, 1700, 2120, 2540, 2960];
  const baseQuizPosition = 3340;
  const npcSprites = [
    { src: brachiosaurusSprite, name: "Brachiosaurus" },
    { src: ankylosaurusSprite, name: "Ankylosaurus" },
    { src: stegosaurusSprite, name: "Stegosaurus" },
    { src: triceratopsSprite, name: "Triceratops" },
    { src: parasaurolophusSprite, name: "Parasaurolophus" },
    { src: spinosaurusSprite, name: "Spinosaurus" },
    { src: raptorSprite, name: "Raptor" },
  ];
  const introSpeechBubble =
    "I just found out that both Undertale and Fallout New Vegas have similar sales estimes, but their budgets were so different (50k vs 8m). How do indie games compete with so many less resources? I must consult the village elders!";
  const introGameImages = [
    {
      src: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/391540/header.jpg?t=1757349115",
      alt: "Undertale header image",
    },
    {
      src: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/22380/header.jpg",
      alt: "Fallout: New Vegas header image",
    },
  ];
  const npcSpeechBubbles = [
    "Let's get a broad look at the indie/non indie trends!",
    "Let's compare the prices, playtime, and reviews of indie and non-indie games.",
    "You've seen a bit about price correlations, now lets look into common prices over time.",
    "Let's see how reviews and ownership vary by genre and price.",
    "Now that you've seen how genres relate to price, let's look at the total genre split between indie/non indie.",
    "How common is success within indie and non indie studios?",
    "You've been looking at the macro view of the gaming industry for quite a while now. Why don't we zoom in to compare individual companies and games and see what patterns emerge.",
  ];
  const visualizationTitles = [
    "Parallel coordinates",
    "Price, playtime, and reviews",
    "Price trends",
    "Genre and platform heatmap",
    "Genre review sentiment",
    "Developer success",
    "Game glyphs",
  ];
  const npc7Dialogues = [
    'Here, blue represents AAA companies and orange represents indie companies. Each "Super Star" is a game by the company in its column, with them ordered top to bottom by popularity.',
    'Take a look at the "Glyph metrics" on the right.',
    "Playtime Skew is how much the average player plays compared to the median player. Disconnect is the difference between critic and fan ratings. Value is how much playtime you get per dollar. DLC is the number of DLCs a game has. Discount is the percentage by which the game is discounted.",
    'Try clicking on a "Super Star".',
    "Now you can see each game more clearly and the exact numbers.",
    'Try clicking on another "Super Star".',
    "Now you can more easily compare two games.",
    'Click on both "Super Stars" to deselect them.',
    "Now that you have got the hang of the controls, let me point out some patterns to you.",
    "Notice how long the Disconnect arms are. This is due to having a low critic score while being highly rated by fans. This suggests that while indie games lack the polish to earn a high critic score, the games themselves are no less enjoyable than AAA titles.",
    "Taking a look at AAA companies now, they are more extreme with their monetization, with games offering more DLCs and discounts. While this means players could get a good deal on their purchase, they should expect to pay more than just the box price for all of the game's content.",
    "Even though indie games are typically much shorter than AAA games, they end up having similar value thanks to the cheaper price point of indies. This fact plays to the indies' advantage, as a shorter, cheaper game has a lower barrier to entry for players, and players can worry less about how much value they are getting.",
    "Of course, there are caveats and outliers to the patterns I have mentioned. Feel free to explore those yourself and press space once you are ready to leave.",
  ];
  const npc7TutorialImageSets: Record<number, { src: string; alt: string }[]> =
    {
      9: [
        {
          src: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/319510/header.jpg?t=1666889251",
          alt: "Five Nights at Freddy's",
        },
        {
          src: "https://image.api.playstation.com/vulcan/ap/rnd/202010/2220/RfRnyMuPPdQraj09cluhX5yZ.png",
          alt: "Risk of Rain 2",
        },
      ],
      10: [
        {
          src: "https://upload.wikimedia.org/wikipedia/en/1/1b/Monster_Hunter_World_cover_art.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original",
          alt: "Monster Hunter: World",
        },
        {
          src: "https://upload.wikimedia.org/wikipedia/en/4/47/Tom_Clancy%27s_Rainbow_Six_Siege_cover_art.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original",
          alt: "Tom Clancy's Rainbow Six Siege",
        },
      ],
      11: [
        {
          src: "https://upload.wikimedia.org/wikipedia/en/d/df/Resident_Evil_4_remake_cover_art.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original",
          alt: "Resident Evil 4",
        },
        {
          src: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT4mmEA7pajIxe51kLWFQcBrSSsDRGxB-GJAQ_W7mjiSA&s=10",
          alt: "Don't Starve",
        },
      ],
    };
  const activeNpc7TutorialImages = $derived(
    activeVisualization === 6
      ? npc7TutorialImageSets[visualizationMessageIndex]
      : undefined,
  );
  const visualizationSpeechBubbles = [
    [
      "This is a parallel coordinates chart. Each line represents a game. Indie games are colored orange. Feel free to hover over a line to see what game it represents!",
      "One trend shown here is that indie games tend to be priced lower (at or under $30).",
      "Another trend is that the review sentiment is higher for indies (at or above 80%).",
    ],
    [],
    [
      "These dots represent common prices per year. The larger dots are the more common price (1st > 2nd > 3rd). The orange dots are indies and the grey are non indies. Same-size overlap is purple; during the overlap insight, all overlapping dots are highlighted. Feel free to hover over a year to see what popular games are those prices!",
      "As you can see, non indie games rose a lot in price in the last 10 years, while indies stayed mostly the same.",
      "It also appears that there was not much overlap between common prices for indie and non indie. This could mean that they have always seemed to occupy different pricing niches.",
    ],
    [],
    [
      "This visualization shows the total review amounts for each genre and how many are indie for each. You can also see the percentage of games in the indie and non indie categories that are of each genre. Feel free to check out example games for each genre!",
      "The casual, simulation, and early access genres are dominated by indies. Casual and simulation appear to be indie specific niches. Maybe early access is a good way for indies to get funds and testing.",
      "Free to play is dominated by non indies.",
      "Action and adventure are the first and second most popular genres for both respectively. This means that both types of developers can make games in the most desired genres",
    ],
    [
      "This visualization explores how many sucessful games can be made by an indie studio vs a non indie studio. You can change the review count to determine what's considered a successful game.",
      "At 100,000 reviews, only non indie studios made more than 2 successful games.",
      "Non indie studios having successful game (100,000 reviews) is about 3 times more likely, given how there are much more indie studios and around the same amount of successful ones. This means that indie studios can be successful, to a level that competes with non indies, but it's a lot more rare.",
    ],
    [
      "Game glyphs message 1.",
      "Game glyphs message 2.",
      "Game glyphs message 3.",
    ],
  ];
  const PLAYER_SPEED = 336;
  const WORLD_TRACK_WIDTH = 7000;
  const groundTileCount = Math.ceil(WORLD_TRACK_WIDTH / 48) + 1;
  const WORLD_MAX_POSITION = 3480;
  const desertPropSourceRects = [
    { x: 3, y: 4, width: 24, height: 28 },
    { x: 36, y: 0, width: 24, height: 32 },
    { x: 69, y: 15, width: 23, height: 17 },
    { x: 3, y: 39, width: 24, height: 9 },
    { x: 40, y: 42, width: 18, height: 6 },
    { x: 64, y: 37, width: 16, height: 11 },
    { x: 96, y: 36, width: 16, height: 12 },
  ] as const;
  const seededRandom = (seed: number) => {
    const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  const desertProps = desertPropSourceRects.flatMap((sprite, spriteIndex) => {
    const count = 6 + Math.floor(seededRandom(spriteIndex + 1) * 5);

    return Array.from({ length: count }, (_, instanceIndex) => {
      const seed = spriteIndex * 100 + instanceIndex + 1;
      const scale = 3.1 + seededRandom(seed + 11) * 1.6;

      return {
        ...sprite,
        left: 120 + seededRandom(seed + 23) * (WORLD_TRACK_WIDTH - 240),
        renderWidth: sprite.width * scale,
        renderHeight: sprite.height * scale,
        sheetWidth: 115 * scale,
        sheetHeight: 48 * scale,
        sheetLeft: -sprite.x * scale,
        sheetTop: -sprite.y * scale,
      };
    });
  });
  const naturePropSources = [
    { src: palmTreeSprite, name: "palm tree" },
    { src: fernSprite, name: "fern" },
  ] as const;
  const natureProps = naturePropSources.flatMap((sprite, spriteIndex) => {
    const count = 6 + Math.floor(seededRandom(100 + spriteIndex) * 5);

    return Array.from({ length: count }, (_, instanceIndex) => {
      const seed = 1000 + spriteIndex * 100 + instanceIndex + 1;
      const scaleOptions =
        sprite.name === "fern" ? [0.5, 0.6, 0.7] : [1.3, 1.4, 1.5];
      const scale =
        scaleOptions[Math.floor(seededRandom(seed + 11) * scaleOptions.length)];

      return {
        ...sprite,
        left: 120 + seededRandom(seed + 23) * (WORLD_TRACK_WIDTH - 240),
        scale,
      };
    });
  });
  const fossilProps = Array.from({ length: 4 }, (_, instanceIndex) => {
    const seed = 2000 + instanceIndex + 1;

    return {
      left: 120 + seededRandom(seed + 23) * (WORLD_TRACK_WIDTH - 240),
      scale:
        [0.325, 0.375, 0.425][Math.floor(seededRandom(seed + 11) * 3)],
      flipped: instanceIndex < 2,
    };
  });
  const undergroundFossilSources = [
    { src: amberMosquitoSprite, name: "amber mosquito" },
    { src: ammoniteSprite, name: "ammonite" },
    { src: boneSprite, name: "bone" },
    { src: ribcageSprite, name: "ribcage" },
    { src: toothSprite, name: "tooth" },
  ] as const;
  const undergroundFossils = undergroundFossilSources.flatMap(
    (fossil, fossilIndex) => {
      const count = 4 + Math.floor(seededRandom(3000 + fossilIndex) * 4);

      return Array.from({ length: count }, (_, instanceIndex) => {
        const seed = 4000 + fossilIndex * 100 + instanceIndex + 1;

        return {
          ...fossil,
          left: 120 + seededRandom(seed + 23) * (WORLD_TRACK_WIDTH - 240),
          top: 20 + seededRandom(seed + 31) * 62,
          scale:
            (0.45 + seededRandom(seed + 11) * 0.4) *
            (fossil.name === "tooth" ? 0.1 : 1),
          rotation: seededRandom(seed + 41) * 360,
        };
      });
    },
  );
  const COLLISION_DISTANCE = 52;
  const NPC_INTERACTION_DISTANCE = 200;
  const npcPositions = $derived(
    baseNpcPositions.map((position) => position + worldOffset),
  );
  const quizPosition = $derived(baseQuizPosition + worldOffset);
  const getMovementMaxBasePosition = () => {
    const nextNpcIndex = highestInteractedNpc + 1;
    if (nextNpcIndex >= baseNpcPositions.length - 1) return WORLD_MAX_POSITION;

    const boundaryStartIndex = nextNpcIndex;
    const boundaryEndIndex = nextNpcIndex + 1;
    return (
      baseNpcPositions[boundaryStartIndex] +
      baseNpcPositions[boundaryEndIndex]
    ) / 2;
  };
  const allNpcsInteracted = $derived(
    baseNpcPositions.every((_, index) => interactedNpcs[index] === true),
  );

  const centerWorldOnPlayer = () => {
    requestAnimationFrame(() => {
      const container = worldContainer;
      if (!container) return;

      container.scrollTo({
        left: Math.max(0, playerPosition - container.clientWidth / 2),
        behavior: "auto",
      });
    });
  };

  const transitionTo = (update: () => void) => {
    if (transitionPhase !== "idle") return;

    transitionPhase = "pixelating";
    window.setTimeout(() => {
      update();
      transitionPhase = "revealing";
      window.setTimeout(() => (transitionPhase = "idle"), 420);
    }, 420);
  };

  const enterVisualization = (index: number) => {
    if (transitionPhase !== "idle") return;
    const bubbleRect = worldSpeechBubble?.getBoundingClientRect();
    if (bubbleRect) {
      transitionBubbleStart = {
        left: bubbleRect.left,
        top: bubbleRect.top,
        right: window.innerWidth - bubbleRect.right,
        bottom: window.innerHeight - bubbleRect.bottom,
      };
    }
    transitionWorldScrollLeft = worldContainer?.scrollLeft ?? 0;
    revisitingNpc = interactedNpcs[index] === true;
    const nextInteractedNpcs = [...interactedNpcs];
    nextInteractedNpcs[index] = true;
    interactedNpcs = nextInteractedNpcs;
    highestInteractedNpc = Math.max(highestInteractedNpc, index);
    activeVisualization = index;
    visualizationMessageIndex = 0;
    visualizationDialogueVisible = true;
    chartPhase = "tutorial";
    analysisIntroVisible = false;
    npc7TutorialFilter = "all";
    clearGlyphSelectionToken += 1;
    transitionPhase = "visualization-dropping";
    window.setTimeout(() => (transitionPhase = "idle"), 1350);
  };

  const exploreVisualization = () => {
    if (transitionPhase !== "idle") return;
    visualizationMessageIndex = 0;
    visualizationDialogueVisible = false;
    chartPhase = "exploration";
    analysisIntroVisible = false;
    npc7TutorialFilter = "all";
  };

  const handleDialogueButtonKeydown = (event: KeyboardEvent) => {
    if (event.key === " ") event.stopPropagation();
  };

  const exitVisualization = () => {
    if (transitionPhase !== "idle") return;
    transitionPhase = "visualization-exiting";
    window.setTimeout(() => {
      activeVisualization = null;
      visualizationMessageIndex = 0;
      chartPhase = "tutorial";
      analysisIntroVisible = false;
      centerWorldOnPlayer();
      transitionPhase = "idle";
    }, 1150);
  };

  const enterQuiz = () => {
    if (transitionPhase !== "idle") return;
    hubWorldScrollBeforeQuiz = worldContainer?.scrollLeft ?? 0;
    focusBeforeQuiz = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    quizPerfect = false;
    quizResumePrompt = quizCompleted;
    activeQuiz = true;
    transitionPhase = "quiz-dropping";
    window.setTimeout(() => {
      transitionPhase = "quiz-arriving";
      window.setTimeout(() => (transitionPhase = "idle"), 1100);
    }, 1100 + 1500);
  };


  const exitQuiz = (update: () => void) => {
    if (transitionPhase !== "idle") return;
    transitionPhase = "quiz-exiting";
    window.setTimeout(() => {
      transitionPhase = "quiz-pulling";
      window.setTimeout(() => {
        update();
        if (transitionPhase === "quiz-pulling") transitionPhase = "idle";
      }, 700);
    }, 1300);
  };

  const enterExploration = () => {
    quizCompleted = true;
    explorationComplete = true;
    transitionPhase = "exploration-dropping";
    window.setTimeout(() => {
      transitionPhase = "exploration-arriving";
      window.setTimeout(() => (transitionPhase = "idle"), 1100);
    }, 1100 + 1500);
  };


  const exitExploration = () => {
    if (transitionPhase !== "idle") return;
    transitionPhase = "exploration-exiting";
    window.setTimeout(() => {
      transitionPhase = "exploration-pulling";
      window.setTimeout(() => {
        explorationComplete = false;
        centerWorldOnPlayer();
        creditsFinalPause = false;
        acknowledgementsActive = true;
        transitionPhase = "idle";
      }, 700);
    }, 1300);
  };

  const finishAcknowledgements = (shortened = false) => {
    if (!acknowledgementsActive || transitionPhase !== "idle") return;

    acknowledgementsActive = false;
    hubReturnTransition = true;

    window.setTimeout(() => {
      hubReturnTransition = false;
      void tick().then(() => {
        requestAnimationFrame(() => {
          worldContainer?.scrollTo({
            left: hubWorldScrollBeforeQuiz,
            behavior: "auto",
          });
          creditsFinalPause = false;
          if (focusBeforeQuiz?.isConnected) focusBeforeQuiz.focus();
          focusBeforeQuiz = null;
        });
      });
    }, shortened ? 450 : 650);
  };

  const retakeQuiz = () => {
    quizResumePrompt = false;
    quizPerfect = false;
  };

  const continueToExploration = () => {
    if (transitionPhase !== "idle") return;
    exitQuiz(() => {
      activeQuiz = false;
      quizPerfect = true;
      enterExploration();
    });
  };

  const continueChartGuide = () => {
    if (!chartSteps || transitionPhase !== "idle") return;
    if (analysisIntroVisible) {
      analysisIntroVisible = false;
      visualizationMessageIndex = 0;
      chartPhase = "analysis";
      return;
    }
    if (!lastChartStep) visualizationMessageIndex += 1;
    else {
      if (chartPhase === "tutorial") {
        analysisIntroVisible = true;
      } else {
        visualizationMessageIndex = 0;
        chartPhase = "exploration";
      }
    }
  };

  const handleChartTutorialAction = (
    action: NonNullable<NonNullable<typeof chartStep>["action"]>,
  ) => {
    if (chartStep?.action === action) continueChartGuide();
  };

  const normalizeExplorationTitle = (value: string) =>
    value
      .toLocaleLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const titleEditDistance = (first: string, second: string) => {
    const previous = Array.from(
      { length: second.length + 1 },
      (_, index) => index,
    );
    for (let row = 1; row <= first.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= second.length; column += 1) {
        current[column] = Math.min(
          current[column - 1] + 1,
          previous[column] + 1,
          previous[column - 1] +
            (first[row - 1] === second[column - 1] ? 0 : 1),
        );
      }
      for (let column = 0; column <= second.length; column += 1)
        previous[column] = current[column];
    }
    return previous[second.length];
  };
  const explorationSuggestions = $derived.by(() => {
    const normalizedQuery = normalizeExplorationTitle(explorationQuery);
    if (normalizedQuery.length < 2) return [];
    return games
      .filter((game) => normalizeExplorationTitle(game.name).includes(normalizedQuery))
      .sort((first, second) => {
        const secondReviewCount = second.positive_reviews + second.negative_reviews;
        const firstReviewCount = first.positive_reviews + first.negative_reviews;
        return secondReviewCount - firstReviewCount || first.name.localeCompare(second.name);
      })
      .slice(0, 8);
  });

  const selectExplorationSuggestion = (game: SteamGame) => {
    explorationQuery = game.name;
    explorationGame = game;
    explorationSearchError = "";
    explorationSearchNotice = "";
    explorationSuggestionsVisible = false;
  };

  const closestExplorationGame = (query: string) => {
    const normalizedQuery = normalizeExplorationTitle(query);
    if (!normalizedQuery) return null;
    return (
      games
        .map((game) => {
          const normalizedTitle = normalizeExplorationTitle(game.name);
          const distanceScore =
            1 -
            titleEditDistance(normalizedQuery, normalizedTitle) /
              Math.max(normalizedQuery.length, normalizedTitle.length, 1);
          const containsScore =
            normalizedTitle.includes(normalizedQuery) ||
            normalizedQuery.includes(normalizedTitle)
              ? 0.25
              : 0;
          return { game, score: Math.min(1, distanceScore + containsScore) };
        })
        .sort(
          (first, second) =>
            second.score - first.score ||
            first.game.name.length - second.game.name.length,
        )[0] ?? null
    );
  };

  const findExplorationGame = (event: SubmitEvent) => {
    event.preventDefault();
    explorationSuggestionsVisible = false;
    const query = explorationQuery.trim();
    const normalizedQuery = normalizeExplorationTitle(query);
    const exactMatch = normalizedQuery
      ? games.find(
          (game) => normalizeExplorationTitle(game.name) === normalizedQuery,
        )
      : null;
    const closestMatch = exactMatch ? null : closestExplorationGame(query);
    const closestGame = closestMatch?.game ?? null;
    const closestScore =
      closestGame && normalizedQuery
        ? 1 -
          titleEditDistance(
            normalizedQuery,
            normalizeExplorationTitle(closestGame.name),
          ) /
            Math.max(
              normalizedQuery.length,
              normalizeExplorationTitle(closestGame.name).length,
              1,
            )
        : 0;
    const match =
      exactMatch ?? (closestGame && closestScore >= 0.45 ? closestGame : null);
    if (!match) {
      explorationGame = null;
      explorationSearchNotice = "";
      explorationSearchError = query
        ? "No close title match found. Try a little more of the game title."
        : "Enter a game title to search.";
      return;
    }
    explorationGame = match;
    explorationSearchError = "";
    explorationSearchNotice = exactMatch
      ? ""
      : `Showing closest match: ${match.name}`;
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

  $effect(() => {
    const container = worldContainer;
    if (loading || loadError || !container || playerPosition !== 80) return;

    playerPosition = Math.max(40, container.clientWidth / 2);
    worldOffset = playerPosition - 80;
    centerWorldOnPlayer();
  });

  $effect(() => {
    const container = worldContainer;
    if (!container || !visualizationTransitionActive) return;
    container.scrollLeft = transitionWorldScrollLeft;
  });

  $effect(() => {
    const bubble = visualizationBubble;
    if (
      activeVisualization === null ||
      !bubble ||
      chartPhase === "exploration"
    ) {
      visualizationBubbleHeight = 0;
      return;
    }

    const updateBubbleHeight = () =>
      (visualizationBubbleHeight = bubble.offsetHeight);
    const observer = new ResizeObserver(updateBubbleHeight);
    observer.observe(bubble);
    updateBubbleHeight();

    return () => observer.disconnect();
  });

  onMount(() => {
    const heldKeys = new Set<string>();
    let animationFrame: number | null = null;
    let previousTimestamp: number | null = null;

    const stopMovement = () => {
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      animationFrame = null;
      previousTimestamp = null;
      playerIsWalking = false;
    };

    const movePlayer = (timestamp: number) => {
      if (
        showIntro ||
        transitionPhase !== "idle" ||
        activeVisualization !== null ||
        activeQuiz ||
        explorationComplete ||
        hubReturnTransition ||
        heldKeys.size === 0
      ) {
        stopMovement();
        return;
      }

      const elapsedSeconds =
        previousTimestamp === null
          ? 0
          : Math.min((timestamp - previousTimestamp) / 1000, 0.05);
      previousTimestamp = timestamp;
      const direction = heldKeys.has("d") ? 1 : -1;
      const halfViewportWidth = (worldContainer?.clientWidth ?? 0) / 2;
      const minimumPlayerPosition = Math.max(40, halfViewportWidth);
      const maximumPlayerPosition = Math.min(
        WORLD_MAX_POSITION + worldOffset,
        getMovementMaxBasePosition() + worldOffset,
        WORLD_TRACK_WIDTH - halfViewportWidth,
      );
      const nextPosition = Math.max(
        minimumPlayerPosition,
        Math.min(
          playerPosition + direction * PLAYER_SPEED * elapsedSeconds,
          maximumPlayerPosition,
        ),
      );
      playerPosition = nextPosition;

      const reachedNpc = npcPositions.findIndex(
        (npcPosition) =>
          Math.abs(npcPosition - nextPosition) <= COLLISION_DISTANCE,
      );
      if (reachedNpc !== -1 && !visitedNpcs[reachedNpc]) {
        visitedNpcs[reachedNpc] = true;
      }

      worldContainer?.scrollTo({
        left: Math.max(0, nextPosition - worldContainer.clientWidth / 2),
        behavior: "auto",
      });
      animationFrame = requestAnimationFrame(movePlayer);
    };

    const startMovement = () => {
      if (animationFrame === null)
        animationFrame = requestAnimationFrame(movePlayer);
    };

    const handleKeydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const key = event.key.toLowerCase();

      if (acknowledgementsActive) {
        event.preventDefault();
        if ((key === " " || key === "spacebar") && !event.repeat) {
          finishAcknowledgements(creditsFinalPause);
        }
        return;
      }

      if (hubReturnTransition) {
        event.preventDefault();
        return;
      }

      const isChartSlider =
        chartSteps && target?.matches('input[type="range"]');
      const isEditable =
        target?.isContentEditable ||
        (target?.tagName === "INPUT" && !isChartSlider) ||
        target?.tagName === "SELECT" ||
        target?.tagName === "TEXTAREA";

      if (isEditable) return;

      if (transitionPhase !== "idle") return;
      if (key === " " || key === "spacebar") {
        if (event.defaultPrevented || event.repeat) return;
        if (showIntro) {
          event.preventDefault();
          showIntro = false;
          return;
        }
        if (activeVisualization !== null) {
          event.preventDefault();
          if (chartPhase === "exploration") {
            if (visualizationDialogueVisible) visualizationDialogueVisible = false;
            else exitVisualization();
            return;
          }
          if (activeVisualization === 6) {
            if (visualizationMessageIndex < 8) {
              visualizationMessageIndex += 1;
            } else if (visualizationMessageIndex === 8) {
              npc7TutorialFilter = "indie";
              visualizationMessageIndex = 9;
              clearGlyphSelectionToken += 1;
            } else if (visualizationMessageIndex === 9) {
              npc7TutorialFilter = "aaa";
              visualizationMessageIndex = 10;
            } else if (visualizationMessageIndex === 10) {
              npc7TutorialFilter = "value";
              visualizationMessageIndex = 11;
            } else if (visualizationMessageIndex === 11) {
              npc7TutorialFilter = "all";
              visualizationMessageIndex = 12;
            } else if (visualizationMessageIndex === 12) {
              if (visualizationDialogueVisible) visualizationDialogueVisible = false;
              else exitVisualization();
            }
            return;
          }
          if (chartGuide) {
            continueChartGuide();
          } else if (
            (activeVisualization === 0 || activeVisualization === 2)
              ? visualizationMessageIndex < 3
              : activeVisualization === 4
                ? visualizationMessageIndex < 4
                : activeVisualization === 5
                  ? visualizationMessageIndex < 3
                : visualizationMessageIndex < 2
          ) {
            visualizationMessageIndex += 1;
          } else {
            if (visualizationDialogueVisible) visualizationDialogueVisible = false;
            else exitVisualization();
          }
          return;
        }
        if (activeQuiz) {
          event.preventDefault();
          exitQuiz(() => {
            activeQuiz = false;
            if (quizPerfect) enterExploration();
            else centerWorldOnPlayer();
          });
        } else if (explorationComplete) {
          event.preventDefault();
          exitExploration();
        }
        return;
      }

      if (
        showIntro ||
        activeVisualization !== null ||
        activeQuiz ||
        explorationComplete
      )
        return;

      const nearbyNpc = npcPositions.findIndex(
        (npcPosition) =>
          Math.abs(npcPosition - playerPosition) <= NPC_INTERACTION_DISTANCE,
      );
      if (key === "e") {
        if (nearbyNpc !== -1) {
          event.preventDefault();
          enterVisualization(nearbyNpc);
        } else if (
          Math.abs(quizPosition - playerPosition) <= COLLISION_DISTANCE &&
          allNpcsInteracted
        ) {
          event.preventDefault();
          enterQuiz();
        }
        return;
      }

      if (key !== "a" && key !== "d") return;

      event.preventDefault();
      heldKeys.delete(key === "a" ? "d" : "a");
      heldKeys.add(key);
      playerFacingLeft = key === "a";
      playerIsWalking = true;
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

  const handleGlyphSelectionChange = (count: number) => {
    if (activeVisualization !== 6) return;
    if (visualizationMessageIndex === 3 && count === 1)
      visualizationMessageIndex = 4;
    else if (visualizationMessageIndex === 5 && count === 2)
      visualizationMessageIndex = 6;
    else if (visualizationMessageIndex === 7 && count === 0)
      visualizationMessageIndex = 8;
  };

  onMount(async () => {
    try {
      // Generated from games_march2025_cleaned.csv by scripts/prepare_march2025.py.
      games = (await d3.csv(
        asset("/games_march2025_visualizations.csv"),
        (row) => ({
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
        }),
      )) as SteamGame[];
    } catch (error) {
      loadError =
        error instanceof Error ? error.message : "Unable to load game data.";
    } finally {
      loading = false;
    }
  });
</script>

<div
  class:screen-blurring={transitionPhase === "pixelating"}
  class:screen-blurring-revealing={transitionPhase === "revealing"}
>
  {#if
    (activeVisualization === null || visualizationTransitionActive) &&
    !explorationComplete &&
    !activeQuiz &&
    !acknowledgementsActive
  }
    <header
      class="page-header"
      style={`background-image: url("${skyBackground}")`}
    >
      <p class="keyboard-hint">
        <kbd>A</kbd> walk left <kbd>D</kbd> walk right <kbd>E</kbd> interact
        <kbd>Space</kbd> return
      </p>
    </header>
  {/if}
  {#if transitionPhase === "visualization-dropping" ||
    transitionPhase === "visualization-exiting"}
    <div
      class="speech-bubble-transition"
      class:is-shrinking={transitionPhase === "visualization-exiting"}
      style={`--bubble-start-left: ${transitionBubbleStart.left}px; --bubble-start-top: ${transitionBubbleStart.top}px; --bubble-start-right: ${transitionBubbleStart.right}px; --bubble-start-bottom: ${transitionBubbleStart.bottom}px`}
      aria-hidden="true"
    ></div>
  {/if}
  {#if acknowledgementsActive}
    <Credits
      onComplete={() => finishAcknowledgements()}
      onFinalPause={() => (creditsFinalPause = true)}
    />
  {:else if hubReturnTransition}
    <div class="hub-return-transition" aria-hidden="true"></div>
  {:else if loading}
    <p role="status">Loading game data...</p>
  {:else if loadError}
    <p role="alert">Could not load the March 2025 dataset: {loadError}</p>
  {:else if activeVisualization !== null && !visualizationTransitionActive}
    <main
      class="visualization-view"
      class:scatterplot-view={activeVisualization === 1}
      class:character-clearance={activeVisualization === 1 || activeVisualization === 3}
      class:visualization-dropping={transitionPhase ===
        "visualization-dropping"}
      class:visualization-exiting={transitionPhase === "visualization-exiting"}
      aria-label={visualizationTitles[activeVisualization]}
      style={`--visualization-bubble-space: ${Math.max(visualizationBubbleHeight, revisitingNpc ? 32 : 0) + 32}px`}
    >
      {#if activeVisualization !== null}
        <div
          class="visualization-character-stage"
          class:characters-settled={transitionPhase === "idle"}
          class:characters-exiting={transitionPhase === "visualization-exiting"}
          aria-hidden="true"
        >
          <div
            class="visualization-transition-character visualization-transition-npc"
          >
            <img src={npcSprites[activeVisualization].src} alt="" />
          </div>
          <div
            class="visualization-transition-character visualization-transition-player"
          >
            <img src={trexSprite} alt="" />
          </div>
        </div>
      {/if}
      {#if
        (chartPhase !== "exploration" || activeVisualization === 1 || activeVisualization === 3) &&
        transitionPhase === "idle" &&
        visualizationDialogueVisible
      }
        <div
          class="npc-prompt visualization-speech-bubble"
          class:with-revisit-actions={revisitingNpc}
          bind:this={visualizationBubble}
        >
          <div class="visualization-dialogue-copy" aria-live="polite">
            {#if activeVisualization === 1 && chartPhase === "analysis"}
              <span class="speech-phase-label">Analysis</span>
            {/if}
            {#if chartPhase === "exploration"}
              <span>
                Once you're done looking, press <kbd>Space</kbd> to return.
              </span>
            {:else if activeVisualization === 6 && visualizationMessageIndex === 12}
              <span>
                Once you're done looking, press <kbd>Space</kbd> to return.
              </span>
            {:else if
              !chartGuide &&
              (((activeVisualization === 0 || activeVisualization === 2) && visualizationMessageIndex === 3) ||
                (activeVisualization === 4 && visualizationMessageIndex === 4) ||
                (activeVisualization === 5 && visualizationMessageIndex === 3) ||
                ((activeVisualization !== 0 && activeVisualization !== 2 && activeVisualization !== 4 && activeVisualization !== 5 && activeVisualization !== 6) && visualizationMessageIndex === 2))}
              <span>
                Once you're done looking, press <kbd>Space</kbd> to return.
              </span>
            {:else if analysisIntroVisible}
              <span>{activeVisualization === 1 ? "Let's explore some patterns." : "Let's look at some patterns."}</span>
            {:else}
              <span>
                {chartStep?.message ??
                  (activeVisualization === 6
                    ? npc7Dialogues[visualizationMessageIndex]
                    : visualizationSpeechBubbles[activeVisualization][
                        visualizationMessageIndex
                      ])}
              </span>
            {/if}
            {#if chartPhase === "analysis" && chartStep && "takeaway" in chartStep && chartStep.takeaway}
              <span class="analysis-takeaway">{chartStep.takeaway}</span>
            {/if}
            {#if chartPhase !== "exploration" && chartStep}
              <span class="tutorial-navigation">
                <button
                  type="button"
                  onclick={continueChartGuide}
                  onkeydown={handleDialogueButtonKeydown}
                >
                  {chartAdvanceLabel}
                </button>
                {#if chartPhase === "tutorial" && visualizationMessageIndex === 0}
                  or Press <kbd>Space</kbd> to Continue
                {/if}
              </span>
            {:else if chartPhase === "tutorial" && visualizationMessageIndex === 0}
              <span>Press <kbd>Space</kbd> to continue.</span>
            {/if}
          </div>
          {#if revisitingNpc}
            <div class="revisit-actions" role="group" aria-label="Revisit options">
              {#if chartPhase !== "exploration"}
                <button
                  type="button"
                  onclick={exploreVisualization}
                  onkeydown={handleDialogueButtonKeydown}
                >Explore</button>
              {/if}
              <button
                type="button"
                onclick={exitVisualization}
                onkeydown={handleDialogueButtonKeydown}
              >Exit</button>
            </div>
          {/if}
        </div>
      {:else if revisitingNpc && transitionPhase === "idle"}
        <button
          class="revisit-exit"
          type="button"
          onclick={exitVisualization}
          onkeydown={handleDialogueButtonKeydown}
        >Exit</button>
      {/if}
      {#if activeNpc7TutorialImages}
        <div
          class="tutorial-image-stack"
          aria-label="Games referenced by this dialogue"
        >
          {#each activeNpc7TutorialImages as image}
            <img src={image.src} alt={image.alt} />
          {/each}
        </div>
      {/if}
      {#if chartGuide}
        <div class="visualization-heading">
          {#if activeVisualization !== 1 && activeVisualization !== 3}
            <p>NPC {activeVisualization + 1} of {visualizationTitles.length}</p>
          {/if}
          <h1>{visualizationTitles[activeVisualization]}</h1>
          {#if chartPhase === "exploration"}
            <p>
              Explore the {activeVisualization === 3 ? "heatmap" : "graphs"}.
            </p>
          {/if}
        </div>
      {:else if activeVisualization === 6}
        <div class="visualization-heading">
          <h1>{visualizationTitles[activeVisualization]}</h1>
        </div>
      {/if}
      {#if activeVisualization === 0}
        <ParallelCoords {games} messageIndex={visualizationMessageIndex} />
      {:else if activeVisualization === 1}
        <PLPScatter
          {games}
          tutorialStep={chartPhase === "exploration"
            ? undefined
            : scatterGuide[chartPhase][visualizationMessageIndex]}
          tutorialInset={visualizationBubbleHeight + 48}
          navigationReady={transitionPhase === "idle"}
          analysisMode={chartPhase === "analysis"}
        />
      {:else if activeVisualization === 2}
        <PriceTrend {games} messageIndex={visualizationMessageIndex} showTrendLines={visualizationMessageIndex === 1} />
      {:else if activeVisualization === 3}
        <GPHeatmap
          {games}
          tutorialStep={chartPhase === "exploration"
            ? undefined
            : heatmapGuide[chartPhase][visualizationMessageIndex]}
          tutorialInset={visualizationBubbleHeight + 48}
          navigationReady={transitionPhase === "idle"}
          analysisMode={chartPhase === "analysis"}
          analysisStepIndex={visualizationMessageIndex}
          onTutorialAction={handleChartTutorialAction}
        />
      {:else if activeVisualization === 4}
        <SplitGenreReviews {games} messageIndex={visualizationMessageIndex} />
      {:else if activeVisualization === 5}
        <DeveloperSuccess {games} messageIndex={visualizationMessageIndex} />
      {:else}
        <Glyphs
          {games}
          interactionEnabled={chartPhase === "exploration" ||
            [3, 5, 7, 9, 10, 11, 12].includes(visualizationMessageIndex)}
          tutorialFilter={activeVisualization === 6
            ? npc7TutorialFilter
            : "all"}
          clearSelectionToken={clearGlyphSelectionToken}
          onSelectionChange={handleGlyphSelectionChange}
        />
      {/if}
    </main>
  {:else if activeQuiz}
    <main
      class="quiz-view"
      class:visualization-dropping={transitionPhase === "quiz-dropping"}
      class:visualization-pulling={transitionPhase === "quiz-pulling"}
      class:quiz-screen-exiting={transitionPhase === "quiz-exiting"}
      aria-labelledby="quiz-title"
    >
      <div
        class="visualization-character-stage"
        class:characters-arriving={transitionPhase === "quiz-arriving"}
        class:characters-settled={transitionPhase === "idle"}
        class:characters-exiting={transitionPhase === "quiz-exiting"}
        aria-hidden="true"
      >
        <div class="visualization-transition-character visualization-transition-npc">
          <img src={quizSprite} alt="" />
        </div>
        <div class="visualization-transition-character visualization-transition-player">
          <img src={trexSprite} alt="" />
        </div>
      </div>
      <div class="quiz-card quiz-card-matching">
        <p class="quiz-kicker" aria-live="polite">Final challenge</p>
        <h1 id="quiz-title">Match the lessons from your journey</h1>
        {#if quizResumePrompt}
          <div class="quiz-resume-prompt">
            <p>You have already completed the quiz.</p>
            <div class="quiz-resume-actions">
              <button type="button" onclick={retakeQuiz}>Retake quiz</button>
              <button type="button" onclick={continueToExploration}>Continue to exploration</button>
            </div>
          </div>
        {:else}
          <div class="quiz-instructions">
            <p><strong>Camera</strong> — Hover over a question with your left hand and an answer with your right using an open palm. Pinch your thumb and index finger together at the same time on each hand to select. If no line appears, try another pair.</p>
            <p><strong>If camera access is denied or fails</strong> — Click a question, then click its answer. To change a match, click the question again and choose a different answer.</p>
            <p>Once every question has a line, click <strong>Check answers</strong>. Get them all right, then press <kbd>Space</kbd> to explore the games.</p>
          </div>
          <QuizMatching
            questions={quizQuestions}
            onResult={(perfect) => (quizPerfect = perfect)}
          />
        {/if}
      </div>
    </main>
  {:else if explorationComplete}
    <main
      class="visualization-view exploration-view"
      class:scatterplot-view={!!explorationGame && explorationVisualization === 1}
      class:price-trend-view={explorationVisualization === 2}
      class:character-clearance={!!explorationGame &&
        (explorationVisualization === 1 || explorationVisualization === 3)}
      class:visualization-dropping={transitionPhase === "exploration-dropping"}
      class:visualization-exiting={transitionPhase === "exploration-exiting"}
      class:visualization-pulling={transitionPhase === "exploration-pulling"}
      aria-labelledby="exploration-title"
    >
      <div
        class="visualization-character-stage"
        class:characters-arriving={transitionPhase === "exploration-arriving"}
        class:characters-settled={transitionPhase === "idle"}
        class:characters-exiting={transitionPhase === "exploration-exiting"}
        aria-hidden="true"
      >
        <div class="visualization-transition-character visualization-transition-player">
          <img src={trexSprite} alt="" />
        </div>
      </div>
      <div class="visualization-heading">
        <p>Quiz complete</p>
        <h1 id="exploration-title">Exploration</h1>
        <p>
          Search for an exact game title, then compare it across all seven
          visualizations.
        </p>
        <p>Press <kbd>Space</kbd> to return to the character world.</p>
      </div>
      <form class="exploration-search" onsubmit={findExplorationGame}>
        <label for="exploration-game">Game title</label>
        <div class="exploration-search-row">
          <div class="exploration-search-input-wrap">
            <input
              id="exploration-game"
              type="search"
              bind:value={explorationQuery}
              oninput={() => (explorationSuggestionsVisible = true)}
              autocomplete="off"
              spellcheck="false"
              placeholder="Enter an exact game title"
              aria-controls="exploration-suggestions"
              aria-autocomplete="list"
            />
            {#if explorationSuggestionsVisible && explorationSuggestions.length > 0}
              <div
                id="exploration-suggestions"
                class="exploration-suggestions"
                role="listbox"
                aria-label="Game title suggestions"
              >
                {#each explorationSuggestions as game (game.app_id)}
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    onclick={() => selectExplorationSuggestion(game)}
                  >
                    {game.name}
                  </button>
                {/each}
              </div>
            {/if}
          </div>
          <button type="submit">Find game</button>
        </div>
        {#if explorationSearchError}<p class="exploration-error" role="alert">
            {explorationSearchError}
          </p>{/if}
        {#if explorationSearchNotice}<p
            class="exploration-notice"
            role="status"
          >
            {explorationSearchNotice}
          </p>{/if}
      </form>
      <nav class="exploration-tabs" aria-label="Exploration visualizations">
        {#each visualizationTitles as title, index}
          <button
            class:active-exploration-tab={explorationVisualization === index}
            type="button"
            onclick={() => (explorationVisualization = index)}
          >
            {title}
          </button>
        {/each}
      </nav>
      {#if explorationGame}
        <div class="exploration-game-summary" class:with-stats={explorationStats.length > 0} aria-live={explorationStats.length ? "polite" : undefined}>
          {#if explorationGame.header_image}<img
              src={explorationGame.header_image}
              alt={`${explorationGame.name} header image`}
            />{/if}
          <div>
            <strong>{explorationGame.name}</strong><span>
              {explorationGame.developer} · {explorationGame.genres.join(
                ", ",
              ) || "Unknown genre"}
            </span>
            {#if explorationStats.length}
              <dl>
                {#each explorationStats as stat (stat.label)}
                  <div><dt>{stat.label}</dt><dd>{stat.value}</dd></div>
                {/each}
              </dl>
            {/if}
          </div>
        </div>
        {#if explorationVisualization === 0}
          <ParallelCoords {games} {explorationGame} />
        {:else if explorationVisualization === 1}
          <PLPScatter {games} {explorationGame} />
        {:else if explorationVisualization === 2}
          <PriceTrend {games} {explorationGame} />
        {:else if explorationVisualization === 3}
          <GPHeatmap {games} {explorationGame} />
        {:else if explorationVisualization === 4}
          <SplitGenreReviews {games} {explorationGame} />
        {:else if explorationVisualization === 5}
          <DeveloperSuccess {games} {explorationGame} />
        {:else}
          <Glyphs {games} {explorationGame} />
        {/if}
      {:else}
        <div class="exploration-placeholder">
          Find a game to begin exploring.
        </div>
      {/if}
    </main>
  {:else}
    <main
      class="world-view"
      bind:this={worldContainer}
      aria-label="Character world"
    >
      <img class="sun-decoration" src={sunSprite} alt="" aria-hidden="true" />
      <div class="world-track">
        <div
          class="sky-background"
          style={`background-image: url("${skyBackground}")`}
          aria-hidden="true"
        ></div>
        <div class="ground" aria-hidden="true">
          {#each Array(4) as _, layerIndex}
            <div class="ground-layer" style={`top: ${layerIndex * 3}rem`}>
              {#each Array(groundTileCount) as _}
                <span class="ground-tile-frame">
                  <img src={desertTileset} alt="" />
                </span>
              {/each}
            </div>
          {/each}
          <div class="ground-gradient" aria-hidden="true"></div>
          <div class="underground-fossils">
            {#each undergroundFossils as fossil}
              <div
                class="underground-fossil"
                style={`left: ${fossil.left}px; top: max(3rem, calc(${fossil.top}% - 6rem)); --underground-scale: ${fossil.scale}; --underground-rotation: ${fossil.rotation}deg`}
              >
                <img src={fossil.src} alt="" />
              </div>
            {/each}
          </div>
        </div>
        <div class="desert-props" aria-hidden="true">
          {#each desertProps as prop}
            <div
              class="desert-prop"
              style={`left: ${prop.left}px; --prop-width: ${prop.renderWidth}px; --prop-height: ${prop.renderHeight}px; --sheet-width: ${prop.sheetWidth}px; --sheet-height: ${prop.sheetHeight}px; --sheet-left: ${prop.sheetLeft}px; --sheet-top: ${prop.sheetTop}px`}
            >
              <div class="desert-prop-sprite">
                <img src={desertPropsSprite} alt="" />
              </div>
            </div>
          {/each}
        </div>
        <div class="nature-props" aria-hidden="true">
          {#each natureProps as prop}
            <div
              class="nature-prop"
              style={`left: ${prop.left}px; --nature-scale: ${prop.scale}`}
            >
              <img src={prop.src} alt="" />
            </div>
          {/each}
        </div>
        <div class="fossil-props" aria-hidden="true">
          {#each fossilProps as prop}
            <div
              class="fossil-prop"
              class:faces-left={prop.flipped}
              style={`left: ${prop.left}px; --fossil-scale: ${prop.scale}`}
            >
              <img src={trexSkullSprite} alt="" />
            </div>
          {/each}
        </div>
        <div
          class="player"
          class:is-walking={playerIsWalking}
          class:faces-left={playerFacingLeft}
          style={`left: ${playerPosition}px`}
          aria-label="Player character"
        >
          <img
            class="dino-sprite"
            src={trexSprite}
            alt="Green T-rex player character"
          />
          {#if showIntro}
            <div class="npc-prompt player-prompt" aria-live="polite">
              <span>{introSpeechBubble}</span>
              <div
                class="intro-game-images"
                aria-label="Games referenced in the opening message"
              >
                {#each introGameImages as image}
                  <img src={image.src} alt={image.alt} />
                {/each}
              </div>
              <span>Press <kbd>Space</kbd> to begin.</span>
            </div>
          {/if}
        </div>
        {#each npcPositions as position, index}
          <div
            class="npc"
            class:visited={visitedNpcs[index]}
            class:faces-left={playerPosition < position}
            style={`left: ${position}px; --npc-breathe-delay: ${index * 0.27}s`}
            aria-label={`NPC ${index + 1}: ${visualizationTitles[index]}`}
          >
            <img
              class="dino-sprite"
              src={npcSprites[index].src}
              alt={`${npcSprites[index].name} NPC`}
            />
            {#if Math.abs(position - playerPosition) <= NPC_INTERACTION_DISTANCE}
              <div
                class="npc-prompt"
                bind:this={worldSpeechBubble}
                aria-label={`${npcSpeechBubbles[index]} Press E to open visualization`}
              >
                <span>{npcSpeechBubbles[index]}</span>
                <span>Press <kbd>E</kbd> to open visualization.</span>
              </div>
            {/if}
          </div>
        {/each}
        <div
          class="quiz-square"
          class:faces-left={playerPosition < quizPosition}
          style={`left: ${quizPosition}px; --npc-breathe-delay: ${npcPositions.length * 0.27}s`}
          aria-label="Final quiz"
        >
          <img class="dino-sprite" src={quizSprite} alt="Blue T-rex quiz NPC" />
          <span class="quiz-marker">?</span>
          {#if Math.abs(quizPosition - playerPosition) <= COLLISION_DISTANCE}
            <div
              class="npc-prompt"
              aria-label={allNpcsInteracted
                ? "Press E to take the quiz"
                : "Talk to all NPCs first"}
            >
              {#if allNpcsInteracted}
                <span>You have learned a lot on your journey. How about we put that knowledge to the test!</span>
                <span>Press <kbd>E</kbd> to start quiz.</span>
              {:else}
                Talk to all NPCs first
              {/if}
            </div>
          {/if}
        </div>
      </div>
    </main>
  {/if}
</div>

<style>
  @font-face {
    font-family: "8bit Operator";
    src: url("/dino_pngs/textboxes/8-bit-operator/8bitOperatorPlus-Regular.ttf")
      format("truetype");
    font-display: swap;
    font-weight: 400;
  }

  @font-face {
    font-family: "8bit Operator";
    src: url("/dino_pngs/textboxes/8-bit-operator/8bitOperatorPlus-Bold.ttf")
      format("truetype");
    font-display: swap;
    font-weight: 700;
  }

  :global(html),
  :global(body) {
    margin: 0;
    overflow-x: hidden;
  }

  :global(body),
  :global(button),
  :global(input),
  :global(select),
  :global(textarea) {
    color: #000;
    font-family: "8bit Operator", monospace;
  }

  :global(body *) {
    color: #000 !important;
  }

  :global(svg text:not(.heatmap-cell-value)),
  :global(svg title) {
    color: #000 !important;
    fill: #000 !important;
  }

  :global(input::placeholder) {
    color: #000 !important;
    opacity: 1;
  }

  :global(h1),
  :global(h2),
  :global(h3),
  :global(h4),
  :global(h5),
  :global(h6),
  :global(strong),
  :global(.game-title),
  :global(.company-label),
  :global(.search-result strong),
  :global(.exploration-game-summary strong) {
    font-family: "8bit Operator", monospace;
    font-weight: 700;
  }

  :global(svg text) {
    font-family: "8bit Operator", monospace;
  }

  .screen-blurring {
    animation: lose-resolution 420ms steps(6, end) forwards;
    transform-origin: center;
    will-change: filter, transform;
  }

  .screen-blurring-revealing {
    animation-name: restore-resolution;
  }

  .visualization-dropping {
    animation: visualization-drop 1.1s cubic-bezier(0.2, 0.85, 0.3, 1) both;
    transform-origin: center top;
    will-change: transform;
  }

  .visualization-pulling {
    animation: visualization-pull 700ms cubic-bezier(0.45, 0, 1, 1) forwards;
    transform-origin: center top;
    will-change: transform;
  }

  .visualization-view.visualization-dropping,
  .visualization-view.visualization-pulling {
    animation: none;
    transform: none;
  }

  .visualization-view.visualization-exiting
    > :not(.visualization-character-stage),
  .visualization-view.visualization-pulling
    > :not(.visualization-character-stage) {
    animation: none;
    opacity: 0;
  }

  .visualization-view.visualization-exiting > .visualization-character-stage,
  .visualization-view.visualization-pulling > .visualization-character-stage {
    animation: none;
    opacity: 0;
  }

  .price-trend-view {
    overflow-y: hidden;
  }

  .exploration-view.visualization-exiting
    > :not(.visualization-character-stage),
  .exploration-view.visualization-pulling
    > :not(.visualization-character-stage) {
    animation: visualization-screen-fade 1.3s ease forwards;
  }

  .quiz-screen-exiting > :not(.visualization-character-stage),
  .quiz-view.visualization-pulling > :not(.visualization-character-stage) {
    animation: visualization-screen-fade 1.3s ease forwards;
  }

  @keyframes visualization-screen-fade {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes visualization-drop {
    0% {
      transform: translateY(-110vh);
    }
    52% {
      transform: translateY(0);
    }
    65% {
      transform: translateY(-8vh);
    }
    75% {
      transform: translateY(0);
    }
    84% {
      transform: translateY(-4vh);
    }
    91% {
      transform: translateY(0);
    }
    96% {
      transform: translateY(-1.5vh);
    }
    100% {
      transform: translateY(0);
    }
  }

  @keyframes visualization-pull {
    from {
      transform: translateY(0);
    }
    to {
      transform: translateY(-105vh);
    }
  }

  @keyframes lose-resolution {
    from {
      filter: blur(0) contrast(1) saturate(1);
      transform: scale(1);
    }

    to {
      filter: blur(12px) contrast(1.35) saturate(0.8);
      transform: scale(1.015);
    }
  }

  @keyframes restore-resolution {
    from {
      filter: blur(12px) contrast(1.35) saturate(0.8);
      transform: scale(1.015);
    }

    to {
      filter: blur(0) contrast(1) saturate(1);
      transform: scale(1);
    }
  }

  .page-header {
    box-sizing: border-box;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    height: 75px;
    padding: 1rem 1.5rem;
    background-position: top left;
    background-repeat: no-repeat;
    background-size: 7000px calc(82vh + 13.5px - 3rem);
    color: #334155;
  }

  .hub-return-transition {
    position: fixed;
    inset: 0;
    z-index: 110;
    background: #000;
    animation: hub-return-reveal 650ms ease-out forwards;
  }

  @keyframes hub-return-reveal {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  .page-header p,
  .visualization-heading p {
    margin: 0;
  }

  .keyboard-hint {
    transform: scale(1.2);
    transform-origin: top left;
    padding: 0.35rem 0.55rem;
    border-radius: 0.35rem;
    background: #fff;
    box-shadow: 0 0.2rem 0.5rem #0f172a33;
    color: #64748b;
    font-size: 0.875rem;
  }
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
    overflow-y: visible;
    background: #fff;
    scrollbar-width: thin;
  }

  .sun-decoration {
    position: fixed;
    top: calc(75px + 0.35rem);
    right: 1.5rem;
    z-index: 3;
    width: clamp(5rem, 9vw, 8rem);
    height: auto;
    opacity: 0.85;
    pointer-events: none;
    image-rendering: pixelated;
  }

  .world-track {
    position: relative;
    width: 7000px;
    min-width: 7000px;
    height: 100%;
  }

  .sky-background {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    height: calc(82vh - 61.5px - 3rem);
    background-position: left -75px;
    background-repeat: no-repeat;
    background-size: 7000px calc(82vh + 13.5px - 3rem);
  }

  .ground {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: calc(18% + 3rem);
    overflow: visible;
    background: #4a2c1b;
  }

  .ground-layer {
    position: absolute;
    right: 0;
    left: 0;
    display: flex;
    height: 3rem;
    overflow: hidden;
  }

  .underground-fossils {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }

  .ground-gradient {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 2;
    height: 12rem;
    pointer-events: none;
    background: linear-gradient(
      to bottom,
      rgba(0, 0, 0, 0) 0%,
      rgba(0, 0, 0, 0.6) 25%,
      rgba(0, 0, 0, 0.8) 50%,
      rgba(0, 0, 0, 1) 75%,
      rgba(0, 0, 0, 1) 100%
    );
  }

  .underground-fossil {
    position: absolute;
    width: 8rem;
    height: 8rem;
    transform: translateX(-50%) rotate(var(--underground-rotation))
      scale(var(--underground-scale));
    transform-origin: 50% 50%;
  }

  .underground-fossil img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .ground-tile-frame {
    display: block;
    width: 3rem;
    height: 3rem;
    flex: 0 0 3rem;
    overflow: hidden;
  }

  .ground-tile-frame img {
    display: block;
    width: 5rem;
    max-width: none;
    height: 5rem;
  }

  .desert-props {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .desert-prop {
    position: absolute;
    bottom: calc(18% + 3rem);
    width: var(--prop-width);
    height: var(--prop-height);
  }

  .desert-prop-sprite {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .desert-prop-sprite img {
    position: absolute;
    top: var(--sheet-top);
    left: var(--sheet-left);
    width: var(--sheet-width);
    max-width: none;
    height: var(--sheet-height);
    image-rendering: pixelated;
  }

  .nature-props {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .nature-prop {
    position: absolute;
    bottom: calc(18% + 3rem);
    width: 8rem;
    height: 8rem;
    transform: translateX(-50%) scale(var(--nature-scale));
    transform-origin: 50% 100%;
  }

  .nature-prop img {
    position: relative;
    top: 0.25rem;
    display: block;
    width: 100%;
    height: 100%;
    opacity: 0.8;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .fossil-props {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .fossil-prop {
    position: absolute;
    bottom: calc(18% + 3rem);
    width: 8rem;
    height: 8rem;
    transform: translateX(-50%) scale(var(--fossil-scale));
    transform-origin: 50% 100%;
  }

  .fossil-prop img {
    position: relative;
    top: 29px;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .fossil-prop.faces-left img {
    transform: scaleX(-1);
  }

  .player,
  .npc,
  .quiz-square {
    position: absolute;
    bottom: calc(18% + 3rem);
    width: clamp(7rem, 10vw, 9rem);
    height: clamp(7rem, 10vw, 9rem);
    transform: translateX(-50%);
  }

  .player {
    z-index: 2;
    will-change: left;
  }

  .npc {
    z-index: 1;
  }

  .npc,
  .quiz-square {
    width: clamp(6.3rem, 9vw, 8.1rem);
    height: clamp(6.3rem, 9vw, 8.1rem);
  }

  .dino-sprite {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    --sprite-direction: 1;
    transform-origin: 50% 100%;
  }

  .player.faces-left .dino-sprite,
  .npc.faces-left .dino-sprite,
  .quiz-square.faces-left .dino-sprite {
    --sprite-direction: -1;
  }

  .player .dino-sprite {
    animation: dino-breathe 2.2s ease-in-out infinite;
  }

  .player.is-walking .dino-sprite {
    animation: dino-walk 300ms ease-in-out infinite;
  }

  .npc .dino-sprite,
  .quiz-square .dino-sprite {
    animation: dino-breathe 2.2s ease-in-out infinite;
    animation-delay: var(--npc-breathe-delay, 0s);
  }

  @keyframes dino-breathe {
    0%,
    100% {
      transform: scaleX(var(--sprite-direction)) translateY(0) scaleY(1);
    }
    50% {
      transform: scaleX(var(--sprite-direction)) translateY(-0.12rem)
        scaleY(1.025);
    }
  }

  @keyframes dino-walk {
    0%,
    100% {
      transform: scaleX(var(--sprite-direction)) translateY(0) rotate(0deg);
    }
    50% {
      transform: scaleX(var(--sprite-direction)) translateY(-0.2rem)
        rotate(-1.5deg);
    }
  }

  .npc-prompt {
    position: absolute;
    bottom: calc(100% + clamp(1.25rem, 2vw, 2rem));
    left: 50%;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: min(82vw, 50rem);
    max-width: min(82vw, 50rem);
    min-height: 0;
    gap: clamp(0.3rem, 0.5vw, 0.6rem);
    padding: clamp(1.1rem, 1.8vw, 1.75rem) clamp(1.25rem, 2.5vw, 2.5rem)
      clamp(1.45rem, 2.4vw, 2.25rem);
    transform: translateX(-50%);
    border: 0.35rem solid #444;
    border-radius: 1.5rem;
    background: #fff;
    box-shadow: 0.45rem 0.45rem 0 #000;
    color: #000;
    animation: dialog-breathe 2.4s ease-in-out infinite;
    will-change: transform;
    font-size: clamp(0.72rem, 0.9vw, 1rem);
    font-weight: 400;
    line-height: 1.25;
    text-align: center;
    white-space: normal;
    overflow-wrap: anywhere;
  }



  .npc-prompt > span {
    max-width: 100%;
  }

  .intro-game-images {
    display: flex;
    gap: 0.6rem;
    justify-content: center;
    max-width: 100%;
  }

  .intro-game-images img {
    display: block;
    width: min(14rem, 42vw);
    aspect-ratio: 460 / 215;
    border: 0.2rem solid #fff;
    border-radius: 0.35rem;
    box-shadow: 0 0.35rem 0.8rem #0f172a33;
    object-fit: cover;
  }


  .npc-prompt::before {
    position: absolute;
    bottom: -0.95rem;
    left: 50%;
    width: 0;
    height: 0;
    border-right: 0.95rem solid transparent;
    border-left: 0.95rem solid transparent;
    border-top: 0.95rem solid #fff;
    content: "";
    transform: translateX(-50%);
    z-index: 2;
  }

  .npc-prompt::after {
    position: absolute;
    bottom: -1.3rem;
    left: 50%;
    width: 0;
    height: 0;
    border-right: 1.3rem solid transparent;
    border-left: 1.3rem solid transparent;
    border-top: 1.3rem solid #444;
    content: "";
    transform: translateX(-50%);
    filter: drop-shadow(0.35rem 0.35rem 0 #000);
    z-index: 1;
  }

  @keyframes dialog-breathe {
    0%,
    100% {
      transform: translateX(-50%) translateY(0);
    }
    50% {
      transform: translateX(-50%) translateY(-0.2rem);
    }
  }

  .npc-prompt kbd {
    position: relative;
    z-index: 1;
    margin-left: 0.15rem;
  }

  .quiz-square {
    display: grid;
    place-items: center;
    z-index: 1;
  }

  .quiz-marker {
    position: absolute;
    top: 0;
    right: 0.2rem;
    display: grid;
    width: 1.6rem;
    height: 1.6rem;
    place-items: center;
    border: 0.15rem solid #fff;
    border-radius: 50%;
    background: #f97316;
    box-shadow: 0 0.2rem 0.35rem #c2410c66;
    color: #fff;
    font-size: 1rem;
    font-weight: 700;
  }

  .quiz-view {
    display: grid;
    min-height: calc(100vh - 75px);
    place-items: center;
    padding: 2rem 1.5rem;
    background: #f8fafc;
  }

  .quiz-card {
    width: min(100%, 38rem);
    padding: 2rem;
    border: 1px solid #cbd5e1;
    border-radius: 1.25rem;
    background: #fff;
    box-shadow: 0 1rem 2rem #0f172a1a;
  }

  .quiz-card.quiz-card-matching {
    width: min(100%, 76rem);
  }

  .quiz-kicker {
    margin: 0;
    color: #f97316;
    font-size: 0.9rem;
    font-weight: 700;
    text-transform: uppercase;
  }

  .quiz-card h1 {
    margin: 0.35rem 0 1.5rem;
    color: #0f172a;
  }

  .quiz-instructions {
    margin: -0.85rem 0 0;
    color: #475569;
    font-size: 0.9rem;
    line-height: 1.4;
    display: grid;
    gap: 0.35rem;
  }

  .quiz-instructions p {
    margin: 0;
  }

  .quiz-resume-prompt {
    display: grid;
    gap: 1rem;
    margin-top: 1.5rem;
    padding: 1.25rem;
    border: 2px solid #fdba74;
    border-radius: 0.75rem;
    background: #fff7ed;
    color: #7c2d12;
  }

  .quiz-resume-prompt p {
    margin: 0;
  }

  .quiz-resume-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .quiz-resume-actions button {
    padding: 0.7rem 0.9rem;
    border: 0;
    border-radius: 0.45rem;
    background: #f97316;
    color: #fff;
    cursor: pointer;
    font: inherit;
    font-weight: 700;
  }

  .quiz-resume-actions button:last-child {
    background: #c2410c;
  }

  .exploration-placeholder {
    display: grid;
    min-height: 20rem;
    place-items: center;
    border: 2px dashed #fdba74;
    border-radius: 1rem;
    background: #fff7ed;
    color: #c2410c;
    font-size: 2rem;
    font-weight: 700;
  }

  .exploration-search {
    margin: 0 auto 1rem;
    width: min(100%, 48rem);
  }
  .exploration-search label {
    display: block;
    margin-bottom: 0.35rem;
    color: #334155;
    font-weight: 700;
  }
  .exploration-search-input-wrap {
    position: relative;
    min-width: 0;
    flex: 1;
  }
  .exploration-search-input-wrap input {
    width: 100%;
  }
  .exploration-suggestions {
    position: absolute;
    z-index: 4;
    top: calc(100% + 0.25rem);
    right: 0;
    left: 0;
    display: grid;
    max-height: 16rem;
    overflow-y: auto;
    border: 1px solid #cbd5e1;
    border-radius: 0.4rem;
    background: #fff;
    box-shadow: 0 0.35rem 0.8rem #0f172a33;
  }
  .exploration-suggestions button {
    padding: 0.55rem 0.7rem;
    border: 0;
    border-bottom: 1px solid #e2e8f0;
    background: #fff;
    color: #334155;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .exploration-suggestions button:last-child {
    border-bottom: 0;
  }
  .exploration-suggestions button:hover,
  .exploration-suggestions button:focus-visible {
    background: #ffedd5;
    color: #c2410c;
    outline: none;
  }

  .exploration-search-row {
    display: flex;
    gap: 0.5rem;
  }
  .exploration-search input {
    min-width: 0;
    flex: 1;
    padding: 0.7rem 0.8rem;
    border: 1px solid #94a3b8;
    border-radius: 0.4rem;
    font: inherit;
  }
  .exploration-search button {
    padding: 0.7rem 1rem;
    border: 0;
    border-radius: 0.4rem;
    background: #f97316;
    color: #fff;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .exploration-error {
    margin: 0.45rem 0 0;
    color: #b91c1c;
    font-size: 0.85rem;
  }
  .exploration-notice {
    margin: 0.45rem 0 0;
    color: #166534;
    font-size: 0.85rem;
  }
  .exploration-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin: 0 auto 1rem;
    width: min(100%, 70rem);
  }
  .exploration-tabs button {
    padding: 0.45rem 0.7rem;
    border: 1px solid #cbd5e1;
    border-radius: 999px;
    background: #fff;
    color: #475569;
    cursor: pointer;
    font: inherit;
    font-size: 0.82rem;
  }
  .exploration-tabs button.active-exploration-tab {
    border-color: #f97316;
    background: #ffedd5;
    color: #c2410c;
    font-weight: 700;
  }
  .exploration-game-summary {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    margin: 0 auto 1rem;
    padding: 0.6rem 0.8rem;
    width: min(100%, 70rem);
    border-left: 3px solid #f97316;
    background: #fff7ed;
  }
  .exploration-game-summary.with-stats {
    box-sizing: border-box;
    border-left-color: #15803d;
    background: #f0fdf4;
  }
  .exploration-game-summary img {
    width: 7rem;
    height: 3.25rem;
    border-radius: 0.25rem;
    object-fit: cover;
  }
  .exploration-game-summary div {
    display: grid;
    gap: 0.15rem;
  }
  .exploration-game-summary.with-stats div {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .exploration-game-summary dl {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
    margin: 0.4rem 0 0;
  }
  .exploration-game-summary dt { font-size: 0.75rem; }
  .exploration-game-summary dd { margin: 0; font-weight: 700; }
  @media (max-width: 600px) {
    .exploration-game-summary.with-stats { flex-wrap: wrap; }
    .exploration-game-summary.with-stats img { display: none; }
  }
  .exploration-game-summary span {
    color: #6b7280;
    font-size: 0.82rem;
  }

  .speech-bubble-transition {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: #444;
    filter: drop-shadow(0.45rem 0.45rem 0 #000);
    clip-path: inset(
      var(--bubble-start-top) var(--bubble-start-right)
        var(--bubble-start-bottom) var(--bubble-start-left) round 1.5rem
    );
    animation: speech-bubble-grow 1.35s cubic-bezier(0.2, 0.7, 0.25, 1)
      forwards;
    pointer-events: none;
  }

  .speech-bubble-transition::before {
    position: absolute;
    inset: 0;
    background: #fff;
    clip-path: inset(
      calc(var(--bubble-start-top) + 0.35rem)
        calc(var(--bubble-start-right) + 0.35rem)
        calc(var(--bubble-start-bottom) + 0.35rem)
        calc(var(--bubble-start-left) + 0.35rem) round 1.15rem
    );
    content: "";
    animation: speech-bubble-inner-grow 1.35s cubic-bezier(0.2, 0.7, 0.25, 1)
      forwards;
  }

  .speech-bubble-transition.is-shrinking {
    clip-path: inset(0 round 0);
    animation: speech-bubble-shrink 1.15s cubic-bezier(0, 0, 0.3, 0.8) forwards;
  }

  .speech-bubble-transition.is-shrinking::before {
    clip-path: inset(0.35rem round 0);
    animation: speech-bubble-inner-shrink 1.15s cubic-bezier(0, 0, 0.3, 0.8)
      forwards;
  }

  @keyframes speech-bubble-grow {
    from {
      clip-path: inset(
        var(--bubble-start-top) var(--bubble-start-right)
          var(--bubble-start-bottom) var(--bubble-start-left) round 1.5rem
      );
    }
    to {
      clip-path: inset(-1rem round 0);
    }
  }

  @keyframes speech-bubble-inner-grow {
    from {
      clip-path: inset(
        calc(var(--bubble-start-top) + 0.35rem)
          calc(var(--bubble-start-right) + 0.35rem)
          calc(var(--bubble-start-bottom) + 0.35rem)
          calc(var(--bubble-start-left) + 0.35rem) round 1.15rem
      );
    }
    to {
      clip-path: inset(-0.65rem round 0);
    }
  }

  @keyframes speech-bubble-shrink {
    from {
      clip-path: inset(0 round 0);
    }
    to {
      clip-path: inset(
        var(--bubble-start-top) var(--bubble-start-right)
          var(--bubble-start-bottom) var(--bubble-start-left) round 1.5rem
      );
    }
  }

  @keyframes speech-bubble-inner-shrink {
    from {
      clip-path: inset(0.35rem round 0);
    }
    to {
      clip-path: inset(
        calc(var(--bubble-start-top) + 0.35rem)
          calc(var(--bubble-start-right) + 0.35rem)
          calc(var(--bubble-start-bottom) + 0.35rem)
          calc(var(--bubble-start-left) + 0.35rem) round 1.15rem
      );
    }
  }

  /* Keep the chart stationary when hover details appear or wrap. */
  .visualization-view :global(.parallel-coordinates .selection) {
    height: 12rem;
    flex-wrap: nowrap;
    justify-content: safe center;
    overflow: auto;
    overflow-wrap: anywhere;
    scrollbar-gutter: stable;
  }

  .visualization-view :global(.parallel-coordinates .selection > *) {
    flex-shrink: 0;
    max-width: 100%;
  }

  @media (max-width: 850px) {
    .visualization-view :global(.parallel-coordinates .selection) {
      height: 16rem;
    }
  }

  .visualization-view {
    --character-stage-height: 8rem;
    position: relative;
    box-sizing: border-box;
    min-height: calc(100vh - 75px);
    padding: 0 clamp(2rem, 10.417vw, 10rem)
      var(--visualization-bubble-space, 2rem);
    overflow-x: hidden;
    scroll-padding-bottom: var(--visualization-bubble-space, 2rem);
  }

  .character-clearance {
    padding-bottom: max(var(--visualization-bubble-space, 2rem), var(--character-stage-height));
  }

  .scatterplot-view,
  :global(body:has(.scatterplot-view)) {
    overflow-x: clip;
  }

  .visualization-speech-bubble {
    position: fixed;
    right: auto;
    bottom: 0.75rem;
    left: 50%;
    z-index: 10;
    margin: 0;
    transform: translateX(-50%);
    font-size: clamp(0.9rem, 1.1vw, 1.2rem);
    line-height: 1.35;
  }

  .visualization-dialogue-copy {
    display: grid;
    min-width: 0;
    gap: inherit;
    place-items: center;
  }

  .speech-phase-label {
    margin-bottom: 0.25rem;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .visualization-speech-bubble.with-revisit-actions {
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 1rem;
  }

  .revisit-actions {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .revisit-actions button, .revisit-exit {
    padding: 0.4rem 0.65rem;
    border: 2px solid #444;
    border-radius: 0.45rem;
    background: #fff;
    font: inherit;
    cursor: pointer;
  }

  .revisit-exit {
    position: fixed;
    right: 1rem;
    bottom: 0.75rem;
    z-index: 10;
  }

  @media (max-width: 520px) {
    .visualization-speech-bubble.with-revisit-actions { grid-template-columns: 1fr; }
    .revisit-actions { flex-direction: row; }
  }

  .visualization-speech-bubble::before {
    top: 50%;
    bottom: auto;
    left: -1.5rem;
    width: 1.5rem;
    height: 2rem;
    border: 0;
    background: #fff;
    clip-path: polygon(0 50%, 100% 0, 100% 100%);
    transform: translateY(-50%);
  }

  .visualization-speech-bubble::after {
    top: 50%;
    right: auto;
    bottom: auto;
    left: -1.75rem;
    width: 1.65rem;
    height: 2.9rem;
    border: 0;
    background: #444;
    clip-path: polygon(0 50%, 100% 0, 100% 100%);
    transform: translateY(-50%);
    filter: drop-shadow(-0.25rem 0.25rem 0 #000);
  }

  .visualization-character-stage {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 8;
    height: var(--character-stage-height, 8rem);
    pointer-events: none;
  }

  .visualization-transition-character {
    position: absolute;
    bottom: 0.5rem;
    width: clamp(4rem, 6vw, 6rem);
    height: clamp(4rem, 6vw, 6rem);
    opacity: 0;
  }

  .visualization-transition-character img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    animation: visualization-character-breathe 2.2s ease-in-out infinite;
  }

  .visualization-transition-npc {
    left: clamp(6.5rem, 16vw, 12rem);
  }

  .visualization-transition-npc img {
    transform: scaleX(-1);
  }

  .visualization-transition-player {
    left: clamp(1rem, 5vw, 4rem);
  }

  .characters-arriving .visualization-transition-npc {
    animation: character-jump-in 850ms cubic-bezier(0.2, 0.8, 0.35, 1) forwards;
  }

  .characters-arriving .visualization-transition-player {
    animation: character-jump-in 850ms 220ms cubic-bezier(0.2, 0.8, 0.35, 1)
      forwards;
  }

  .characters-settled .visualization-transition-character {
    opacity: 1;
    transform: translateY(0);
  }

  .characters-exiting .visualization-transition-player {
    animation: character-jump-out 1.05s cubic-bezier(0.35, 0, 0.8, 0.2) forwards;
  }

  .characters-exiting .visualization-transition-npc {
    animation: character-jump-out 1.05s 180ms cubic-bezier(0.35, 0, 0.8, 0.2)
      forwards;
  }

  @keyframes character-jump-in {
    0% {
      opacity: 1;
      transform: translateY(110%);
    }
    58% {
      opacity: 1;
      transform: translateY(-1.8rem);
    }
    78% {
      opacity: 1;
      transform: translateY(0.2rem);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes character-jump-out {
    0% {
      opacity: 1;
      transform: translateY(0);
    }
    28% {
      opacity: 1;
      transform: translateY(-2rem);
    }
    100% {
      opacity: 1;
      transform: translateY(115%);
    }
  }

  @keyframes visualization-character-breathe {
    0%,
    100% {
      transform: translateY(0) scaleY(1);
    }
    50% {
      transform: translateY(-0.08rem) scaleY(1.02);
    }
  }

  .visualization-transition-npc img {
    animation-name: visualization-npc-breathe;
  }

  @keyframes visualization-npc-breathe {
    0%,
    100% {
      transform: scaleX(-1) translateY(0) scaleY(1);
    }
    50% {
      transform: scaleX(-1) translateY(-0.08rem) scaleY(1.02);
    }
  }

  .tutorial-navigation {
    font-size: 0.875em;
  }

  .tutorial-navigation button {
    border: 0;
    border-radius: 0.2rem;
    padding: 0.2rem 0.35rem;
    background: transparent;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .tutorial-navigation button:focus-visible {
    outline: 2px solid currentColor;
  }

  .tutorial-image-stack {
    position: fixed;
    right: clamp(1rem, 4vw, 4rem);
    bottom: calc(var(--visualization-bubble-space, 2rem) + 1rem);
    z-index: 9;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: min(9rem, 12vw);
  }

  .tutorial-image-stack img {
    display: block;
    width: 100%;
    border: 0.2rem solid #fff;
    border-radius: 0.35rem;
    box-shadow: 0 0.35rem 0.8rem #0f172a33;
    object-fit: cover;
    animation: tutorial-image-fade-in 220ms ease-out;
  }

  @keyframes tutorial-image-fade-in {
    from {
      opacity: 0;
      transform: translateY(0.35rem);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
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
    transform: scale(1.2);
    transform-origin: top left;
      margin-top: 0.5rem !important;
    }

    .npc.visited {
      background: #16a34a;
      box-shadow:
        0 0 0 0.35rem #dcfce7,
        0 0.35rem 0.5rem #16653466;
    }

    .visualization-view {
      padding-inline: 1rem;
    }

    .intro-game-images img {
      width: min(11rem, 42vw);
    }

    .tutorial-image-stack {
      right: 1rem;
      width: min(6.5rem, 19vw);
    }
  }
</style>




