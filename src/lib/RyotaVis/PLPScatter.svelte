<script lang="ts">
  import * as d3 from 'd3';
  import { untrack } from 'svelte';
  import type { SteamGame } from '../../types';
  import { centerTutorialTarget, type ScatterPlotMode, type ScatterTutorialStep } from './chartTutorials';
  import { isFeaturedGame as isFeatured } from './featuredGames';

  type Props = {
    games: SteamGame[];
    width?: number;
    height?: number;
    tutorialStep?: ScatterTutorialStep;
    tutorialInset?: number;
    navigationReady?: boolean;
    analysisMode?: boolean;
    explorationGame?: SteamGame | null;
  };
  type SelectedPoint = { game: SteamGame; chart: 'reviews' | 'sentiment' | 'playtime' };

  let { games, width = 1240, height = 420, tutorialStep, tutorialInset = 0, navigationReady = true, analysisMode = false, explorationGame = null }: Props = $props();
  let reviewsSection = $state<HTMLElement>();
  let playtimeSection = $state<HTMLElement>();
  let sentimentSection = $state<HTMLElement>();
  let filtersSection = $state<HTMLDivElement>();
  let filtersHeight = $state(0);
  const tutorialTarget = $derived(tutorialStep && {
    reviews: reviewsSection,
    playtime: playtimeSection,
    sentiment: sentimentSection,
    filters: filtersSection
  }[tutorialStep.focus]);
  $effect(() => {
    if (!navigationReady || !tutorialTarget) return;
    if (tutorialStep?.focus === 'filters') {
      tutorialTarget.scrollIntoView({ block: 'nearest' });
      return;
    }
    return centerTutorialTarget(tutorialTarget, tutorialInset, filtersHeight);
  });
  let minimumReviews = $state(0);
  let minimumPrice = $state(0);
  let maximumPrice = $state(100);
  let minimumPriceInput = $state<HTMLInputElement>();
  let maximumPriceInput = $state<HTMLInputElement>();
  let priceTrack = $state<HTMLDivElement>();
  type PriceBound = 'minimum' | 'maximum';
  let priceDrag: { pointerId: number; bound: PriceBound | null } | null = null;
  let selectedPoint = $state<SelectedPoint | null>(null);
  const plotModes: { value: ScatterPlotMode; label: string }[] = [
    { value: 'points', label: 'Points' },
    { value: 'hexbin', label: 'Hexbin' }
  ];
  let plotMode = $state<ScatterPlotMode>('hexbin');
  const hexbinMode = $derived(plotMode === 'hexbin');
  const hexbinAnalysis = $derived(analysisMode && hexbinMode);
  const activeAnalysisChart = $derived(hexbinAnalysis ? tutorialStep?.focus : undefined);
  const exampleGameIds = $derived(hexbinAnalysis ? tutorialStep?.exampleGameIds : undefined);
  const chartId = $props.id();

  const gap = 44;
  const margin = { top: 36, right: 24, bottom: 58, left: 76 };
  const panelWidth = $derived(Math.max(280, (width - gap) / 2));
  const plotWidth = $derived(Math.max(1, panelWidth - margin.left - margin.right));
  const plotHeight = $derived(Math.max(1, height - margin.top - margin.bottom));

  const isIndie = (game: SteamGame) => game.genres.some((genre) => genre.toLowerCase() === 'indie');
  const reviewCount = (game: SteamGame) => game.positive_reviews + game.negative_reviews;
  const positiveReviewPercent = (game: SteamGame) => game.positive_reviews / reviewCount(game) * 100;
  const priceLimit = 100;
  const reviewLimit = 1_000_000;
  const playtimeLimit = 166.7 * 60;
  const sentimentLimit = 100;
  function hasPlotValues(game: SteamGame) {
    const { price_no_sales: price, avg_playtime_forever: playtime } = game;
    const reviews = reviewCount(game);
    const positive = positiveReviewPercent(game);
    return Number.isFinite(price) && price >= 0 &&
      Number.isFinite(playtime) && playtime >= 0 &&
      Number.isFinite(reviews) && reviews >= 1 &&
      Number.isFinite(positive) && positive >= 0 && positive <= sentimentLimit;
  }
  const sampledPoints = $derived.by(() => {
    const eligibleGames = games.filter((game) =>
      hasPlotValues(game) && game.price_no_sales <= priceLimit && reviewCount(game) <= reviewLimit &&
      game.avg_playtime_forever > 0 && game.avg_playtime_forever <= playtimeLimit);
    const shuffle = d3.shuffler(d3.randomLcg(0.314159));
    const sample = (indie: boolean) => {
      const group = eligibleGames.filter((game) => isIndie(game) === indie);
      return shuffle(group).slice(0, Math.round(group.length * 0.4));
    };
    const featuredGames = eligibleGames.filter(isFeatured);
    return Array.from(new Set([...sample(true), ...sample(false), ...featuredGames]), (game) => ({ game }));
  });
  const exploredGame = $derived(explorationGame && hasPlotValues(explorationGame) ? explorationGame : null);
  const plotPoints = $derived.by(() => {
    const game = exploredGame;
    if (!game || sampledPoints.some((point) => point.game.app_id === game.app_id)) return sampledPoints;
    return [...sampledPoints, { game }];
  });
  const maxReviews = $derived(d3.max(plotPoints, ({ game }) => reviewCount(game)) ?? 1);
  type PlotDomain = [number, number];
  type PlotZoom = { x: PlotDomain; y: PlotDomain };
  type PlotAxis = {
    scale: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>;
    limits: PlotDomain;
    logarithmic?: boolean;
  };
  const priceDomain = $derived<PlotDomain>([0, Math.max(priceLimit, exploredGame?.price_no_sales ?? 0)]);
  const reviewDomain = $derived<PlotDomain>([1, Math.max(reviewLimit, exploredGame ? reviewCount(exploredGame) : 0)]);
  const playtimeDomain = $derived<PlotDomain>([0, Math.max(playtimeLimit, exploredGame?.avg_playtime_forever ?? 0)]);
  const sentimentDomain: PlotDomain = [0, sentimentLimit];
  let reviewsZoom = $state<PlotZoom | null>(null);
  let playtimeZoom = $state<PlotZoom | null>(null);
  let sentimentZoom = $state<PlotZoom | null>(null);
  function resetPlotZoom() {
    reviewsZoom = null;
    playtimeZoom = null;
    sentimentZoom = null;
    selectedPoint = null;
  }
  $effect(() => {
    if (explorationGame) resetPlotZoom();
  });
  function changePlotMode(mode: ScatterPlotMode) {
    if (mode === plotMode) return;
    reviewsZoom = null;
    playtimeZoom = null;
    plotMode = mode;
    selectedPoint = null;
  }
  $effect(() => {
    if (tutorialStep?.resetView) {
      minimumReviews = 0;
      minimumPrice = 0;
      maximumPrice = priceLimit;
      resetPlotZoom();
    }
    const mode = tutorialStep?.plotMode;
    if (mode) untrack(() => changePlotMode(mode));
  });
  function moveAxis(
    { scale, limits, logarithmic }: PlotAxis,
    { position = 0, factor = 1, displacement = 0 }: { position?: number; factor?: number; displacement?: number }
  ): PlotDomain {
    // Translate and resize in the same coordinates as the displayed axis.
    const transform = logarithmic ? Math.log : Number;
    const untransform = logarithmic ? Math.exp : Number;
    const [min, max] = limits.map(transform);
    const [low, high] = scale.domain().map(transform);
    const [start, end] = scale.range();
    const fullSpan = max - min;
    const span = high - low;
    const nextSpan = Math.max(fullSpan / 10000, Math.min(fullSpan, span * factor));
    if (nextSpan >= fullSpan) return limits;
    const nextLow = low + ((position - start) * (span - nextSpan) - displacement * span) / (end - start);
    const boundedLow = Math.max(min, Math.min(max - nextSpan, nextLow));
    return [Math.max(limits[0], untransform(boundedLow)), Math.min(limits[1], untransform(boundedLow + nextSpan))];
  }
  function plotNavigation(node: SVGGElement, chart: SelectedPoint['chart']) {
    const axes = (): { x: PlotAxis; y: PlotAxis } => {
      if (chart === 'reviews') return {
        x: { scale: reviewsX, limits: priceDomain },
        y: { scale: reviewsY, limits: reviewDomain, logarithmic: true }
      };
      if (chart === 'playtime') return {
        x: { scale: playtimePriceX, limits: priceDomain },
        y: { scale: playtimeY, limits: playtimeDomain }
      };
      return {
        x: { scale: reviewCountX, limits: sentimentBaseX.domain() as PlotDomain, logarithmic: true },
        y: { scale: sentimentY, limits: sentimentDomain }
      };
    };
    const setZoom = (zoom: PlotZoom | null) => {
      if (chart === 'reviews') reviewsZoom = zoom;
      else if (chart === 'playtime') playtimeZoom = zoom;
      else sentimentZoom = zoom;
      selectedPoint = null;
      hoveredBin = null;
    };
    const onWheel = (event: WheelEvent) => {
      if (hexbinAnalysis) return;
      const [px, py] = d3.pointer(event, node);
      if (!withinPlot(px, py) || event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? plotHeight : 1);
      const factor = Math.exp(Math.max(-1, Math.min(1, delta * 0.002)));
      const { x, y } = axes();
      const nextX = moveAxis(x, { position: px, factor });
      const nextY = moveAxis(y, { position: py, factor });
      setZoom(nextX === x.limits && nextY === y.limits ? null : { x: nextX, y: nextY });
    };

    const isZoomed = () => (chart === 'reviews' ? reviewsZoom : chart === 'playtime' ? playtimeZoom : sentimentZoom) !== null;
    const clickDistance = 4;
    type PanEvent = d3.D3DragEvent<SVGGElement, unknown, { x: number; y: number }>;
    const pan = d3.drag<SVGGElement, unknown, { x: number; y: number }>()
      .container(() => node)
      .touchable(false)
      .clickDistance(clickDistance)
      .filter((event: MouseEvent) => event.button === 0 && !event.ctrlKey && isZoomed() && withinPlot(...d3.pointer(event, node)))
      .on('start', (start: PanEvent) => {
        const down = start.sourceEvent as MouseEvent;
        let previousX = start.x;
        let previousY = start.y;
        let dragging = false;
        start.on('drag', (event: PanEvent) => {
          if (!node.isConnected || !isZoomed()) return;
          if (!dragging) {
            const mouse = event.sourceEvent as MouseEvent;
            if (Math.hypot(mouse.clientX - down.clientX, mouse.clientY - down.clientY) <= clickDistance) return;
            dragging = true;
            node.classList.add('is-panning');
          }
          const { x, y } = axes();
          setZoom({
            x: moveAxis(x, { displacement: event.x - previousX }),
            y: moveAxis(y, { displacement: event.y - previousY })
          });
          previousX = event.x;
          previousY = event.y;
        });
      })
      .on('end', () => node.classList.remove('is-panning'));
    const selection = d3.select<SVGGElement, unknown>(node).call(pan);
    node.addEventListener('wheel', onWheel, { passive: false });
    return {
      destroy() {
        selection.on('.drag', null);
        node.removeEventListener('wheel', onWheel);
      }
    };
  }
  // Keep the threshold range tied to the comparison sample.
  const thresholdMax = $derived(Math.max(1, Math.round(d3.quantile(sampledPoints.map(({ game }) => reviewCount(game)), 0.75) ?? 1)));
  const reviewsX = $derived(d3.scaleLinear().domain(reviewsZoom?.x ?? priceDomain).range([0, plotWidth]));
  const playtimePriceX = $derived(d3.scaleLinear().domain(playtimeZoom?.x ?? priceDomain).range([0, plotWidth]));
  const reviewsY = $derived(d3.scaleLog().domain(reviewsZoom?.y ?? reviewDomain).range([plotHeight, 0]));
  const sentimentBaseX = $derived(d3.scaleLog().domain([1, Math.max(10, maxReviews)]).nice());
  const reviewCountX = $derived(d3.scaleLog().domain(sentimentZoom?.x ?? sentimentBaseX.domain()).range([0, plotWidth]));
  const sentimentY = $derived(d3.scaleLinear().domain(sentimentZoom?.y ?? sentimentDomain).range([plotHeight, 0]));
  const reviewCountTicks = $derived(reviewCountX.ticks(5));
  const playtimeY = $derived(d3.scaleLinear().domain(playtimeZoom?.y ?? playtimeDomain).range([plotHeight, 0]));
  const reviewPriceTicks = $derived(reviewsX.ticks(5));
  const playtimePriceTicks = $derived(playtimePriceX.ticks(5));
  const reviewTicks = $derived(reviewsY.ticks(5));
  const sentimentTicks = $derived(sentimentY.ticks(5));
  const playtimeTicks = $derived(playtimeY.ticks(5));

  const meetsReviewThreshold = (game: SteamGame) => reviewCount(game) >= minimumReviews;
  // All panels use the intersection of their visible domains, including zoom.
  const withinPlot = (x: number, y: number) => Number.isFinite(x) && Number.isFinite(y) &&
    x >= -1e-8 && x <= plotWidth + 1e-8 && y >= -1e-8 && y <= plotHeight + 1e-8;
  const visibleInAllPlots = (game: SteamGame) =>
    withinPlot(reviewsX(game.price_no_sales), reviewsY(reviewCount(game))) &&
    withinPlot(playtimePriceX(game.price_no_sales), playtimeY(game.avg_playtime_forever)) &&
    withinPlot(reviewCountX(reviewCount(game)), sentimentY(positiveReviewPercent(game)));
  const rangePoints = $derived(plotPoints.filter(({ game }) =>
    (game.app_id === explorationGame?.app_id || (meetsReviewThreshold(game) && game.price_no_sales >= minimumPrice && game.price_no_sales <= maximumPrice)) &&
    visibleInAllPlots(game)));
  const comparisonGames = $derived(exampleGameIds?.flatMap((id) => {
    const point = rangePoints.find(({ game }) => game.app_id === id);
    return point ? [point.game] : [];
  }) ?? []);
  function setMinimumReviews(value: number) {
    if (!Number.isFinite(value)) return;
    minimumReviews = Math.round(Math.max(0, Math.min(value, thresholdMax)));
    resetPlotZoom();
  }
  function setMaximumPrice(value: number) {
    if (!Number.isFinite(value)) return;
    maximumPrice = Math.round(Math.max(minimumPrice, Math.min(value, priceLimit)));
    resetPlotZoom();
  }
  function setMinimumPrice(value: number) {
    if (!Number.isFinite(value)) return;
    minimumPrice = Math.round(Math.max(0, Math.min(value, maximumPrice)));
    resetPlotZoom();
  }
  function resetPriceRange() {
    minimumPrice = 0;
    maximumPrice = priceLimit;
    resetPlotZoom();
  }
  function priceAtPointer(event: PointerEvent) {
    const track = priceTrack?.getBoundingClientRect();
    if (!track?.width) return null;
    return Math.round((event.clientX - track.left) / track.width * priceLimit);
  }
  function movePriceHandle(bound: PriceBound, price: number, focus = false) {
    const lower = bound === 'minimum';
    if (lower) setMinimumPrice(price);
    else setMaximumPrice(price);
    if (focus) (lower ? minimumPriceInput : maximumPriceInput)?.focus({ preventScroll: true });
  }
  function startPriceDrag(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (event.button !== 0 || priceDrag) return;
    const price = priceAtPointer(event);
    if (price === null) return;
    // When the handles coincide, let the direction of the drag pick the handle.
    const bound = minimumPrice === maximumPrice && price === minimumPrice
      ? null : price < (minimumPrice + maximumPrice) / 2 ? 'minimum' : 'maximum';
    priceDrag = { pointerId: event.pointerId, bound };
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (bound) movePriceHandle(bound, price, true);
  }
  function updatePriceDrag(event: PointerEvent) {
    if (priceDrag?.pointerId !== event.pointerId) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      endPriceDrag(event);
      return;
    }
    const price = priceAtPointer(event);
    if (price === null || (!priceDrag.bound && price === minimumPrice)) return;
    const bound = priceDrag.bound ?? (price < minimumPrice ? 'minimum' : 'maximum');
    movePriceHandle(bound, price, priceDrag.bound === null);
    priceDrag.bound = bound;
  }
  function endPriceDrag(event: PointerEvent) {
    if (priceDrag?.pointerId === event.pointerId) priceDrag = null;
  }
  const formatPlaytime = (minutes: number) => minutes >= 60 ? `${(minutes / 60).toFixed(1)}h` : `${minutes.toFixed(0)}m`;
  const formatReviews = d3.format('.2s');
  const color = (game: SteamGame) => isIndie(game) ? '#ea580c' : '#0284c7';
  const priceLabel = (game: SteamGame) => game.is_free || game.price_no_sales === 0 ? 'Free' : `$${game.price_no_sales.toFixed(2)}`;
  const tooltipWidth = 190;
  const tooltipY = (chart: SelectedPoint['chart']) => {
    if (!selectedPoint) return 0;
    const game = selectedPoint.game;
    const position = chart === 'reviews' ? reviewsY(reviewCount(game))
      : chart === 'playtime' ? playtimeY(game.avg_playtime_forever)
      : sentimentY(positiveReviewPercent(game));
    // Keep a clear gap above the point, even at the edge of the graph.
    return position - 60 - 12;
  };

  const isSelected = (game: SteamGame) => selectedPoint?.game.app_id === game.app_id;
  const isHighlighted = (game: SteamGame) => isSelected(game) || isFeatured(game);
  const selectPoint = (game: SteamGame, chart: SelectedPoint['chart']) => {
    selectedPoint = isSelected(game) && selectedPoint?.chart === chart ? null : { game, chart };
  };
  const pointKeydown = (event: KeyboardEvent, game: SteamGame, chart: SelectedPoint['chart']) => {
    if (event.repeat) return;
    // Reserve Space for advancing the guide while it is active.
    const activateWithSpace = event.key === ' ' && !tutorialStep;
    if (event.key === 'Enter' || activateWithSpace) {
      event.preventDefault();
      selectPoint(game, chart);
    } else if (event.key === 'Escape') selectedPoint = null;
  };
  // Draw featured points over regular points, and the current selection over both.
  const pointPriority = (game: SteamGame) => isSelected(game) ? 2 : isFeatured(game) ? 1 : 0;
  const isExploration = (game: SteamGame) => explorationGame?.app_id === game.app_id;
  const orderedPoints = $derived([...rangePoints].sort((a, b) => pointPriority(a.game) - pointPriority(b.game)));
  // Use exactly the same games for points, hexbins, and linked selection.
  const reviewPoints = $derived(orderedPoints);
  const playtimePoints = $derived(orderedPoints);
  const plotTooltipX = (chart: 'reviews' | 'playtime') => selectedPoint
    ? (chart === 'reviews' ? reviewsX : playtimePriceX)(selectedPoint.game.price_no_sales) + 12 : 0;
  const sentimentPoints = $derived(orderedPoints);
  const sentimentTooltipX = $derived(selectedPoint
    ? reviewCountX(reviewCount(selectedPoint.game)) + 12 : 0);
  type ProjectedPoint = { x: number; y: number; yValue: number; game: SteamGame };
  const reviewPositions = $derived(reviewPoints.map(({ game }) => ({
    x: reviewsX(game.price_no_sales), y: reviewsY(reviewCount(game)), yValue: reviewCount(game), game
  })));
  const playtimePositions = $derived(playtimePoints.map(({ game }) => ({
    x: playtimePriceX(game.price_no_sales), y: playtimeY(game.avg_playtime_forever), yValue: game.avg_playtime_forever, game
  })));
  const sentimentPositions = $derived(sentimentPoints.map(({ game }) => ({
    x: reviewCountX(reviewCount(game)), y: sentimentY(positiveReviewPercent(game)), yValue: positiveReviewPercent(game), game
  })));

  const animationBatches = <T,>(items: T[], size = 60) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

  const hexRadius = 10;
  const hexStepX = Math.sqrt(3) * hexRadius;
  const hexStepY = 1.5 * hexRadius;
  const hexagon = Array.from({ length: 6 }, (_, index) => {
    const angle = (index * 60 - 90) * Math.PI / 180;
    return `${hexRadius * Math.cos(angle)},${hexRadius * Math.sin(angle)}`;
  }).join(' ');

  type Hexbin = {
    x: number; y: number; indie: number; nonIndie: number; indieSum: number; nonIndieSum: number;
    featuredIndie: string[]; featuredNonIndie: string[];
  };
  const featuredNames = (bin: Hexbin, indie: boolean) => indie ? bin.featuredIndie : bin.featuredNonIndie;
  function hexbin(points: ProjectedPoint[]) {
    const bins = new Map<string, Hexbin>();
    for (const { x, y, yValue, game } of points) {
      // Round fractional axial coordinates to the nearest hex center.
      const q = x / hexStepX - y / (2 * hexStepY);
      const r = y / hexStepY;
      const third = -q - r;
      let column = Math.round(q);
      let row = Math.round(r);
      const other = Math.round(third);
      const columnError = Math.abs(column - q);
      const rowError = Math.abs(row - r);
      const otherError = Math.abs(other - third);
      if (columnError > rowError && columnError > otherError) column = -row - other;
      else if (rowError > otherError) row = -column - other;

      const key = `${column},${row}`;
      let bin = bins.get(key);
      if (!bin) {
        bin = {
          x: hexStepX * (column + row / 2), y: hexStepY * row,
          indie: 0, nonIndie: 0, indieSum: 0, nonIndieSum: 0, featuredIndie: [], featuredNonIndie: []
        };
        bins.set(key, bin);
      }
      const indie = isIndie(game);
      if (indie) {
        bin.indie += 1;
        bin.indieSum += yValue;
      } else {
        bin.nonIndie += 1;
        bin.nonIndieSum += yValue;
      }
      if (isFeatured(game)) featuredNames(bin, indie).push(game.name);
    }
    return [...bins.values()];
  }
  const reviewHexbins = $derived(hexbinMode ? hexbin(reviewPositions) : []);
  const playtimeHexbins = $derived(hexbinMode ? hexbin(playtimePositions) : []);
  const sentimentHexbins = $derived(hexbinMode ? hexbin(sentimentPositions) : []);
  let mergedRows = $state({ reviews: false, playtime: false, sentiment: false });
  type Chart = keyof typeof mergedRows;
  let hoveredBin = $state.raw<{ chart: Chart; indie: boolean; bin: Hexbin } | null>(null);
  const formatBinAverage: Record<Chart, (value: number) => string> = {
    reviews: (value) => `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} reviews`,
    playtime: (value) => `${(value / 60).toFixed(1)} hours`,
    sentiment: (value) => `${value.toFixed(1)}%`
  };
  function comparisonValue(game: SteamGame, chart: Chart) {
    if (chart === 'sentiment') return `${formatBinAverage.sentiment(positiveReviewPercent(game))} positive reviews`;
    const value = chart === 'reviews' ? reviewCount(game) : game.avg_playtime_forever;
    return `${priceLabel(game)} · ${formatBinAverage[chart](value)}`;
  }
  const categoryTotals = $derived({
    indie: rangePoints.filter(({ game }) => isIndie(game)).length,
    nonIndie: rangePoints.filter(({ game }) => !isIndie(game)).length
  });
  function binSummary(chart: Chart, bin: Hexbin, indie: boolean) {
    const count = indie ? bin.indie : bin.nonIndie;
    const total = indie ? categoryTotals.indie : categoryTotals.nonIndie;
    const share = d3.format('.2~%')(total > 0 ? count / total : 0);
    const average = count > 0 ? (indie ? bin.indieSum : bin.nonIndieSum) / count : 0;
    return `${indie ? 'Indie' : 'Non-indie'}: ${share}, avg. ${formatBinAverage[chart](average)}`;
  }
  const hexHalfWidth = hexStepX / 2;
  const leftHexHalf = `0,${-hexRadius} 0,${hexRadius} ${-hexHalfWidth},${hexRadius / 2} ${-hexHalfWidth},${-hexRadius / 2}`;
  const rightHexHalf = `0,${-hexRadius} ${hexHalfWidth},${-hexRadius / 2} ${hexHalfWidth},${hexRadius / 2} 0,${hexRadius}`;
  const maxBinCount = (bins: Hexbin[]) => d3.max(bins, (bin) => Math.max(bin.indie, bin.nonIndie)) ?? 0;
  const reviewBinMax = $derived(maxBinCount(reviewHexbins));
  const playtimeBinMax = $derived(maxBinCount(playtimeHexbins));
  const sentimentBinMax = $derived(maxBinCount(sentimentHexbins));
  const binOpacity = (count: number, maxCount: number) => 0.25 + 0.75 * Math.sqrt(count / maxCount);
  function densitySpectrum(color: string, maxCount: number) {
    const stops = Array.from({ length: 9 }, (_, index) => {
      const count = 1 + (maxCount - 1) * index / 8;
      return d3.rgb(color).copy({ opacity: binOpacity(count, maxCount) }).formatRgb();
    });
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }
  const gameGroups = [
    { indie: true, label: 'Indie', id: 'indie', color: '#ea580c' },
    { indie: false, label: 'Non-indie', id: 'non-indie', color: '#0284c7' }
  ];
  type GameGroup = (typeof gameGroups)[number];
  type CalloutAnchor = { x: number; y: number; name: string; color: string; emphasized?: boolean };
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  function pointAnchors(points: ProjectedPoint[], group: GameGroup, merged: boolean): CalloutAnchor[] {
    return points.filter(({ game }) => isFeatured(game) && (merged || isIndie(game) === group.indie))
      .map(({ x, y, game }) => ({ x, y, name: game.name, color: color(game) }));
  }
  function binAnchors(bins: Hexbin[], group: GameGroup, merged: boolean): CalloutAnchor[] {
    return (merged ? gameGroups : [group]).flatMap((category) => bins.flatMap((bin) => {
      const split = merged && bin.indie > 0 && bin.nonIndie > 0;
      const offset = split ? (category.indie ? -hexHalfWidth / 2 : hexHalfWidth / 2) : 0;
      return featuredNames(bin, category.indie).map((name) => ({
        x: clamp(bin.x + offset, 0, plotWidth), y: clamp(bin.y, 0, plotHeight), name, color: category.color
      }));
    }));
  }
  function analysisBinAnchors(bins: Hexbin[], points: ProjectedPoint[], group: GameGroup, merged: boolean): CalloutAnchor[] {
    const anchors = binAnchors(bins, group, merged);
    if (!comparisonGames.length) return anchors;
    // Use exact positions for the comparison while the other labels continue to identify bins.
    const emphasized = points.filter(({ game }) => comparisonGames.includes(game) && (merged || isIndie(game) === group.indie))
      .map(({ x, y, game }) => ({ x, y, name: game.name, color: color(game), emphasized: true }));
    return [...emphasized, ...anchors.filter(({ name }) => !emphasized.some((anchor) => anchor.name === name))];
  }
  function layoutCallouts(anchors: CalloutAnchor[], allowSideLabels: boolean) {
    const labelHeight = 16;
    const verticalOffsets = Array.from({ length: 9 }, (_, i) => [-24 - i * 20, 9 + i * 20]).flat();
    // Crowded sentiment bins can leave room beside a marker even when both rows around it are full.
    if (allowSideLabels) verticalOffsets.push(-labelHeight / 2);
    const placed: { anchor: CalloutAnchor; x: number; y: number; width: number; lineX: number; lineY: number }[] = [];
    // Place lower sentiment labels before the crowded cluster at the top can push them down.
    const ordered = [...anchors].sort((a, b) =>
      Number(!!b.emphasized) - Number(!!a.emphasized) ||
      (allowSideLabels ? b.y - a.y : a.y - b.y) || a.x - b.x);
    for (const anchor of ordered) {
      const width = anchor.name.length * (anchor.emphasized ? 8 : 7.2) + 4;
      // Try nearby positions first, leaving room for the other labels and dots.
      const leftEdges = [anchor.x - width / 2, ...[14, 36, 72, 120].flatMap((gap) => [anchor.x + gap, anchor.x - width - gap])];
      const candidates = verticalOffsets.flatMap((dy) =>
        leftEdges.map((left) => ({
          x: clamp(left, 2, plotWidth - width - 2), y: clamp(anchor.y + dy, 2, plotHeight - labelHeight - 2)
        }))
      );
      const score = ({ x, y }: { x: number; y: number }) => {
        const labelOverlap = placed.filter((other) =>
          x < other.x + other.width + 3 && x + width + 3 > other.x &&
          y < other.y + labelHeight + 3 && y + labelHeight + 3 > other.y).length;
        const dotOverlap = anchors.filter((dot) =>
          dot.x >= x - 6 && dot.x <= x + width + 6 && dot.y >= y - 6 && dot.y <= y + labelHeight + 6).length;
        const dx = anchor.x - clamp(anchor.x, x, x + width);
        const dy = anchor.y - clamp(anchor.y, y, y + labelHeight);
        return (labelOverlap + dotOverlap) * 1000 + Math.hypot(dx, dy) + (dx === 0 ? 10 : 0);
      };
      let best = candidates[0];
      let bestScore = Infinity;
      for (const candidate of candidates) {
        const candidateScore = score(candidate);
        if (candidateScore < bestScore) {
          best = candidate;
          bestScore = candidateScore;
        }
      }
      const { x, y } = best;
      placed.push({ anchor, x, y, width, lineX: clamp(anchor.x, x, x + width), lineY: clamp(anchor.y, y, y + labelHeight) });
    }
    return placed;
  }
</script>

{#snippet gameCallouts(anchors: CalloutAnchor[], showDots: boolean, dimUnfocused = false, allowSideLabels = false)}
  <g class="featured-callouts" aria-hidden="true">
    {#each layoutCallouts(anchors, allowSideLabels) as { anchor, x, y, lineX, lineY } (anchor.name)}
      {@const alignRight = allowSideLabels && lineX < anchor.x}
      <g class:emphasized-callout={anchor.emphasized} class:muted-callout={dimUnfocused && !anchor.emphasized}>
        <line x1={anchor.x} y1={anchor.y} x2={lineX} y2={lineY} stroke={anchor.color} />
        {#if anchor.emphasized}<circle class="callout-halo" cx={anchor.x} cy={anchor.y} r="8" />{/if}
        {#if showDots}<circle class="callout-dot" cx={anchor.x} cy={anchor.y} r={anchor.emphasized ? 5.5 : 4.5} fill={anchor.color} />{/if}
        <text x={alignRight ? lineX - 2 : x + 2} y={y + 12} text-anchor={alignRight ? 'end' : 'start'}>{anchor.name}</text>
      </g>
    {/each}
  </g>
{/snippet}

{#snippet pointCallouts(points: ProjectedPoint[], group: GameGroup, chart: Chart)}
  {@const merged = mergedRows[chart]}
  {#if !merged || !group.indie}
    {@render gameCallouts(pointAnchors(points, group, merged), false)}
  {/if}
{/snippet}

{#snippet analysisBand(scale: PlotAxis['scale'], limits: PlotDomain, axis: 'x' | 'y', kind: string)}
  {@const [domainMin, domainMax] = scale.domain()}
  {@const low = Math.max(limits[0], domainMin)}
  {@const high = Math.min(limits[1], domainMax)}
  {#if high > low}
    <rect class={`analysis-band ${kind}`} x={axis === 'x' ? scale(low) : 0} y={axis === 'y' ? scale(high) : 0}
      width={axis === 'x' ? scale(high) - scale(low) : plotWidth}
      height={axis === 'y' ? scale(low) - scale(high) : plotHeight} />
  {/if}
{/snippet}

{#snippet analysisBands(chart: Chart, group: GameGroup, merged: boolean)}
  {#if activeAnalysisChart === chart && (!merged || group.indie)}
    <!-- In a merged row, draw shared bands once beneath both sets of hexbins. -->
    {#if chart === 'reviews'}
      {@render analysisBand(reviewsX, [0, 20], 'x', 'price-band')}
      {#if exampleGameIds}{@render analysisBand(reviewsY, [800_000, 900_000], 'y', 'comparison-band')}{/if}
    {:else if chart === 'playtime'}
      {#if group.indie}{@render analysisBand(playtimePriceX, [0, 20], 'x', 'price-band')}{/if}
      {#if exampleGameIds}{@render analysisBand(playtimeY, [75 * 60, 90 * 60], 'y', 'comparison-band')}{/if}
    {:else}
      {@render analysisBand(sentimentY, [90, 100], 'y', 'rating-band')}
      {@render analysisBand(reviewCountX, [1, 100], 'x', 'review-volume-band')}
      {@render analysisBand(reviewCountX, [10_000, Infinity], 'x', 'review-volume-band')}
    {/if}
  {/if}
{/snippet}

{#snippet hexbinPlot(bins: Hexbin[], points: ProjectedPoint[], id: string, group: GameGroup, chart: Chart, maxCount: number)}
  {@const merged = mergedRows[chart]}
  {@const groupBins = bins.filter((bin) => group.indie ? bin.indie > 0 : bin.nonIndie > 0)}
  <defs><clipPath {id}><rect width={plotWidth} height={plotHeight} /></clipPath></defs>
  <g clip-path={`url(#${id})`}>
    {@render analysisBands(chart, group, merged)}
    {#each animationBatches(groupBins, 24) as binBatch, batchIndex}
      <g class="falling-batch hexbin-falling-batch" style={`--fall-delay: ${batchIndex * 120}ms`}>
      {#each binBatch as bin}
      {@const count = group.indie ? bin.indie : bin.nonIndie}
      {@const names = featuredNames(bin, group.indie)}
      {@const summary = binSummary(chart, bin, group.indie)}
      <polygon
        points={merged && bin.indie && bin.nonIndie ? (group.indie ? leftHexHalf : rightHexHalf) : hexagon}
        transform={`translate(${bin.x} ${bin.y})`}
        fill={group.color}
        fill-opacity={binOpacity(count, maxCount)}
        stroke="#fff"
        stroke-width="0.75"
        role="img"
        aria-label={names.length ? `${summary}. Featured games: ${names.join(', ')}.` : summary}
        onpointerenter={() => hoveredBin = { chart, indie: group.indie, bin }}
        onpointerleave={() => {
          if (hoveredBin?.bin === bin && hoveredBin.indie === group.indie) hoveredBin = null;
        }}
      />
    {/each}
      </g>
    {/each}
  </g>
  {#if !merged || !group.indie}
    {@const isActive = activeAnalysisChart === chart}
    {@const anchors = isActive && exampleGameIds ? analysisBinAnchors(bins, points, group, merged) : binAnchors(bins, group, merged)}
    {@render gameCallouts(anchors, true, isActive, chart === 'sentiment')}
  {/if}
  {#if exploredGame && (merged ? !group.indie : isIndie(exploredGame) === group.indie)}
    {@const point = points.find(({ game }) => isExploration(game))}
    {#if point}
      {@render explorationMarker(point, chart)}
    {/if}
  {/if}
  {#if hoveredBin?.chart === chart && bins.includes(hoveredBin.bin) && (merged ? !group.indie : group.indie === hoveredBin.indie)}
    {@const bin = hoveredBin.bin}
    {@const shared = merged && bin.indie > 0 && bin.nonIndie > 0}
    {@const names = shared ? [...bin.featuredIndie, ...bin.featuredNonIndie] : featuredNames(bin, hoveredBin.indie)}
    {@const width = 260}
    {@const summaryHeight = shared ? 60 : 42}
    {@const height = summaryHeight + (names.length ? 20 + names.length * 16 : 0)}
    {@const x = Math.max(0, Math.min(bin.x + hexRadius + 4, plotWidth - width))}
    {@const y = Math.max(0, Math.min(bin.y - height - 4, plotHeight - height))}
    <g class="tooltip" transform={`translate(${x} ${y})`}>
      <rect {width} {height} rx="4" />
      <text x="9" y="17">Share of visible category</text>
      <text x="9" y="34">{binSummary(chart, bin, shared || hoveredBin.indie)}</text>
      {#if shared}<text x="9" y="51">{binSummary(chart, bin, false)}</text>{/if}
      {#if names.length}
        <text x="9" y={summaryHeight + 12} font-weight="700">Featured games</text>
        {#each names as name, index}
          <text x="9" y={summaryHeight + 28 + index * 16}>{name}</text>
        {/each}
      {/if}
    </g>
  {/if}
{/snippet}

{#snippet explorationMarker(point: ProjectedPoint, chart: Chart)}
  {@const { game, x, y } = point}
  {@const reviews = `${reviewCount(game).toLocaleString()} reviews`}
  {@const first = chart === 'sentiment' ? reviews : `Price: ${priceLabel(game)}`}
  {@const second = chart === 'reviews' ? reviews : chart === 'playtime'
    ? `Average playtime: ${formatPlaytime(game.avg_playtime_forever)}`
    : `${positiveReviewPercent(game).toFixed(1)}% positive reviews`}
  {@const boxWidth = Math.min(plotWidth, 230)}
  {@const left = clamp(x - boxWidth / 2, 0, plotWidth - boxWidth)}
  {@const top = y >= 76 ? y - 76 : y + 16}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard focus reveals the same game details as hover.) -->
  <circle class="exploration-ring game-marker" cx={x} cy={y} r="10" role="img" tabindex="0"
    aria-label={`${game.name}, ${first}, ${second}`} />
  <foreignObject x={left} y={top} width={boxWidth} height="60" class="game-tooltip" aria-hidden="true">
    <div>
      <strong>{game.name}</strong>
      <span>{first}</span>
      <span>{second}</span>
    </div>
  </foreignObject>
{/snippet}

{#snippet analysisShares(matches: (game: SteamGame) => boolean, minReviews = 1)}
  {#each gameGroups as group (group.id)}
    {@const eligible = rangePoints.filter(({ game }) => isIndie(game) === group.indie && reviewCount(game) >= minReviews)}
    <span><strong>{group.label}</strong> {eligible.length ? d3.format('.1%')(eligible.filter(({ game }) => matches(game)).length / eligible.length) : 'No qualifying games'}</span>
  {/each}
{/snippet}

{#snippet analysisKey(chart: Chart)}
  {#if activeAnalysisChart === chart}
    <div class="analysis-key">
      <div class="analysis-regions">
        {#if chart === 'reviews'}
          <span class="analysis-key-label price-band">Below $20</span>
          {@render analysisShares((game) => game.price_no_sales < 20)}
          {#if exampleGameIds}<span class="analysis-key-label comparison-band">800K–900K reviews</span>{/if}
        {:else if chart === 'playtime'}
          <span class="analysis-key-label price-band">Indie games from $0 to $20</span>
          {#if exampleGameIds}<span class="analysis-key-label comparison-band">75–90 hours average playtime</span>{/if}
        {:else}
          <span class="analysis-key-label rating-band">90%+ positive reviews</span>
          <span>With 100+ reviews</span>
          {@render analysisShares((game) => positiveReviewPercent(game) >= 90, 100)}
        {/if}
      </div>
      {#if chart === 'sentiment'}
        <div class="analysis-regions">
          <span class="analysis-key-label review-volume-band">Under 100 reviews · wider spread</span>
          <span class="analysis-key-label review-volume-band">10,000+ reviews · concentrated near high ratings</span>
        </div>
      {/if}
      {#if comparisonGames.length}
        <div class="analysis-regions">
          {#each comparisonGames as game (game.app_id)}
            <span><strong>{game.name}</strong> · {comparisonValue(game, chart)}</span>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet mergeControls(chart: keyof typeof mergedRows, maxCount: number)}
  <div class="row-controls">
    {#if hexbinMode && maxCount > 0}
      <div class="density-legend" role="group" aria-label="Density legend, games per hexagon">
        <span>Games per hexagon</span>
        <div class="legend-spectrum">
          {#each gameGroups as group (group.id)}
            <span class="legend-ramp" style:background={densitySpectrum(group.color, maxCount)} aria-hidden="true"></span>
          {/each}
          <div class="legend-range">
            <span>1</span>
            {#if maxCount > 1}<span>{maxCount.toLocaleString()}</span>{/if}
          </div>
        </div>
      </div>
      {#if mergedRows[chart]}
        <div class="shared-hex-key">
          <svg viewBox="-11 -11 22 22" aria-hidden="true">
            <polygon points={leftHexHalf} fill={gameGroups[0].color} />
            <polygon points={rightHexHalf} fill={gameGroups[1].color} />
          </svg>
          <span><strong>Shared hexagon</strong><br />Indie left, non-indie right</span>
        </div>
      {/if}
    {/if}
    <button type="button" onclick={() => {
      hoveredBin = null;
      mergedRows[chart] = !mergedRows[chart];
    }}>
      {mergedRows[chart] ? 'Split' : 'Merge'}
    </button>
  </div>
{/snippet}

<section class="price-comparisons" class:hexbin-analysis={hexbinAnalysis}>
  <div class="legend" aria-label="Point color legend">
    <span><i class="swatch indie"></i>Indie</span>
    <span><i class="swatch non-indie"></i>Non-indie</span>

  </div>

  <p class="selection-help">All plots use the same games. Zooming, panning, and filtering any plot change which games are shown across all plots.</p>
  <p class="selection-help">{#if hexbinMode}Darker hexagons contain more games. Labeled dots mark hexagons with featured games. Hover over a hexagon for percentages and averages.{:else}Featured games are labeled. Click any point to compare that game across all plots.{/if}</p>
  <p class="selection-help">
    {#if hexbinAnalysis}Scrolling and wheel zoom are paused during Hexbin analysis.
    {:else}Scroll to zoom, then hold the left mouse button and drag to pan. Both panels in the row move together.
    {/if}
  </p>
  {#if explorationGame && !exploredGame}
    <p role="status">The scatterplots need valid price and playtime values and at least one review to plot {explorationGame.name}.</p>
  {/if}
  <div class="plot-controls">
    <button onclick={resetPlotZoom}>Reset all plots zoom</button>
    {#each plotModes as mode (mode.value)}
      <button aria-pressed={plotMode === mode.value} onclick={() => changePlotMode(mode.value)}>{mode.label}</button>
    {/each}
  </div>
  {#if plotPoints.length > 0}
    <div class="scatter-filters" bind:this={filtersSection} bind:clientHeight={filtersHeight} role="group" aria-label="Scatterplot filters">
      <div>
        <div class="threshold-heading">
          <label for={`${chartId}-minimum-reviews`}>Minimum review count</label>
          <span aria-live="polite">{minimumReviews.toLocaleString()}</span>
          <button type="button" onclick={() => setMinimumReviews(0)}>Reset reviews</button>
        </div>
        <input id={`${chartId}-minimum-reviews`} class="threshold-slider" type="range" min="0" max={thresholdMax} step="1"
          value={minimumReviews} aria-valuetext={`At least ${minimumReviews.toLocaleString()} total reviews`}
          oninput={(event) => setMinimumReviews(event.currentTarget.valueAsNumber)} />
        <div class="threshold-endpoints"><span>0</span><span>{thresholdMax.toLocaleString()} reviews (75th percentile)</span></div>
      </div>
      <div>
        <div class="threshold-heading">
          <span class="filter-label" id={`${chartId}-price-range`}>Price range</span>
          <span aria-live="polite">${minimumPrice}–${maximumPrice}</span>
          <button type="button" onclick={resetPriceRange}>Reset price</button>
        </div>
        <div class="price-range" role="group" aria-labelledby={`${chartId}-price-range`}
          onpointerdown={startPriceDrag} onpointermove={updatePriceDrag}
          onpointerup={endPriceDrag} onpointercancel={endPriceDrag} onlostpointercapture={endPriceDrag}
          style:--range-start={`${minimumPrice / priceLimit * 100}%`} style:--range-end={`${maximumPrice / priceLimit * 100}%`}>
          <div class="price-track" bind:this={priceTrack}></div>
          <input type="range" min="0" max={priceLimit} step="1" value={minimumPrice} bind:this={minimumPriceInput}
            aria-label="Minimum price" aria-valuetext={`Minimum price $${minimumPrice}`}
            oninput={(event) => {
              setMinimumPrice(event.currentTarget.valueAsNumber);
              event.currentTarget.valueAsNumber = minimumPrice;
            }} />
          <input type="range" min="0" max={priceLimit} step="1" value={maximumPrice} bind:this={maximumPriceInput}
            aria-label="Maximum price" aria-valuetext={`Maximum price $${maximumPrice}`}
            oninput={(event) => {
              setMaximumPrice(event.currentTarget.valueAsNumber);
              event.currentTarget.valueAsNumber = maximumPrice;
            }} />
        </div>
        <div class="threshold-endpoints"><span>$0</span><span>${priceLimit}</span></div>
      </div>
    </div>
  {/if}
  {#if hexbinMode && exploredGame}
    <p class="selection-help">Hover over the green circle to see {exploredGame.name}’s values for that plot.</p>
  {/if}
  {#if selectedPoint && !hexbinMode}
    <div class="selection-info" role="status">
      <strong>{selectedPoint.game.name}</strong>
      <span>{priceLabel(selectedPoint.game)} &middot; {reviewCount(selectedPoint.game).toLocaleString()} reviews &middot; {formatPlaytime(selectedPoint.game.avg_playtime_forever)} average playtime &middot; {positiveReviewPercent(selectedPoint.game).toFixed(1)}% positive reviews</span>
      <button onclick={() => selectedPoint = null}>Clear selection</button>
    </div>
  {/if}

  {#if plotPoints.length === 0}
    <p>No games meet the data requirements and limits of all three plots.</p>
  {:else}
    {#if rangePoints.length === 0}
      <p role="status">No games match all plot ranges and filters. Reset zoom or adjust the filters.</p>
    {/if}
    <div class="charts">
      <section bind:this={reviewsSection} class="chart-row" aria-labelledby={`${chartId}-reviews-heading`}>
        <h3 id={`${chartId}-reviews-heading`}>Price vs. Review Count</h3>
        {@render analysisKey('reviews')}
        <div class="chart-pair" class:merged={mergedRows.reviews}>
          {#each gameGroups as group (group.id)}
            {@const panelPoints = reviewPoints.filter(({ game }) => isIndie(game) === group.indie)}
            <svg class:non-indie={!group.indie} viewBox={`0 0 ${panelWidth} ${height}`} role="img" aria-label={`Price vs. Review Count, ${group.label}`}>
              <g use:plotNavigation={'reviews'} class:pan-enabled={reviewsZoom !== null} transform={`translate(${margin.left} ${margin.top})`}>
                <text class="chart-title panel-heading" x={plotWidth / 2} y={-14} text-anchor="middle" fill={group.color}>{group.label}</text>
                <rect class="zoom-target" width={plotWidth} height={plotHeight} fill="transparent" />
                <g class="panel-axes">
                  {#each reviewTicks as tick}
                    <line class="grid-line" x1="0" x2={plotWidth} y1={reviewsY(tick)} y2={reviewsY(tick)} />
                    <text class="tick-label" x={-10} y={reviewsY(tick)} text-anchor="end" dominant-baseline="middle">{formatReviews(tick)}</text>
                  {/each}
                  {#each reviewPriceTicks as tick}
                    <line class="grid-line" y1="0" y2={plotHeight} x1={reviewsX(tick)} x2={reviewsX(tick)} />
                    <text class="tick-label" x={reviewsX(tick)} y={plotHeight + 18} text-anchor="middle">${d3.format("~g")(tick)}</text>
                  {/each}
                </g>
                {#if hexbinMode}
                  {@render hexbinPlot(reviewHexbins, reviewPositions, `${chartId}-reviews-${group.id}-hexbin`, group, 'reviews', reviewBinMax)}
                {:else}
                  {#each animationBatches(panelPoints) as pointBatch, batchIndex}
                    <g class="falling-batch" style={`--fall-delay: ${batchIndex * 45}ms`}>
                      {#each pointBatch as point}
                    <circle
                      class:exploration-point={isExploration(point.game)}
                      cx={reviewsX(point.game.price_no_sales)}
                      cy={reviewsY(reviewCount(point.game))}
                      r="3.5"
                      fill={color(point.game)}
                      opacity={isHighlighted(point.game) ? 1 : selectedPoint ? 0.12 : 0.75}
                      stroke={isHighlighted(point.game) ? '#172033' : 'white'}
                      stroke-width={isHighlighted(point.game) ? 1 : 0.3}
                      role="button"
                      tabindex="0"
                      aria-label={`Select ${isFeatured(point.game) ? 'featured game ' : ''}${point.game.name}, ${priceLabel(point.game)}`}
                      aria-pressed={isSelected(point.game)}
                      onclick={() => selectPoint(point.game, 'reviews')}
                      onkeydown={(event) => pointKeydown(event, point.game, 'reviews')}
                    >
                      {#if isFeatured(point.game)}<title>{point.game.name}</title>{/if}
                    </circle>
                      {/each}
                    </g>
                  {/each}
                  {#if explorationGame && panelPoints.some(({ game }) => isExploration(game))}
                    <circle class="exploration-ring" cx={reviewsX(explorationGame.price_no_sales)} cy={reviewsY(reviewCount(explorationGame))} r="10" aria-hidden="true" />
                  {/if}
                  {@render pointCallouts(reviewPositions, group, 'reviews')}
                {/if}
                {#if !hexbinMode && selectedPoint && panelPoints.some(({ game }) => game.app_id === selectedPoint?.game.app_id)}
                  <g class="tooltip" transform={`translate(${plotTooltipX('reviews')} ${tooltipY('reviews')})`}>
                    <rect width={tooltipWidth} height="60" rx="4" />
                    <text x="9" y="18">{selectedPoint.game.name}</text>
                    <text x="9" y="36">Price: {priceLabel(selectedPoint.game)}</text>
                    <text x="9" y="54">Reviews: {reviewCount(selectedPoint.game).toLocaleString()}</text>
                  </g>
                {/if}
                <g class="panel-axes">
                  <line class="axis" x1="0" x2={plotWidth} y1={plotHeight} y2={plotHeight} />
                  <line class="axis" x1="0" x2="0" y1="0" y2={plotHeight} />
                  <text class="axis-label" x={plotWidth / 2} y={plotHeight + 44} text-anchor="middle">Price (USD)</text>
                  <text class="axis-label" transform={`translate(${-58} ${plotHeight / 2}) rotate(-90)`} text-anchor="middle">Review count (log scale)</text>
                </g>
              </g>
            </svg>
          {/each}
        </div>
        {@render mergeControls('reviews', reviewBinMax)}
      </section>

      <section bind:this={playtimeSection} class="chart-row" aria-labelledby={`${chartId}-playtime-heading`}>
        <h3 id={`${chartId}-playtime-heading`}>Price vs. Playtime</h3>
        {@render analysisKey('playtime')}
        <div class="chart-pair" class:merged={mergedRows.playtime}>
          {#each gameGroups as group (group.id)}
            {@const panelPoints = playtimePoints.filter(({ game }) => isIndie(game) === group.indie)}
            <svg class:non-indie={!group.indie} viewBox={`0 0 ${panelWidth} ${height}`} role="img" aria-label={`Price vs. Playtime, ${group.label}`}>
              <g use:plotNavigation={'playtime'} class:pan-enabled={playtimeZoom !== null} transform={`translate(${margin.left} ${margin.top})`}>
                <text class="chart-title panel-heading" x={plotWidth / 2} y={-14} text-anchor="middle" fill={group.color}>{group.label}</text>
                <rect class="zoom-target" width={plotWidth} height={plotHeight} fill="transparent" />
                <g class="panel-axes">
                  {#each playtimeTicks as tick}
                    <line class="grid-line" x1="0" x2={plotWidth} y1={playtimeY(tick)} y2={playtimeY(tick)} />
                    <text class="tick-label" x={-10} y={playtimeY(tick)} text-anchor="end" dominant-baseline="middle">{d3.format('~g')(tick / 60)}</text>
                  {/each}
                  {#each playtimePriceTicks as tick}
                    <line class="grid-line" y1="0" y2={plotHeight} x1={playtimePriceX(tick)} x2={playtimePriceX(tick)} />
                    <text class="tick-label" x={playtimePriceX(tick)} y={plotHeight + 18} text-anchor="middle">${d3.format("~g")(tick)}</text>
                  {/each}
                </g>
                {#if hexbinMode}
                  {@render hexbinPlot(playtimeHexbins, playtimePositions, `${chartId}-playtime-${group.id}-hexbin`, group, 'playtime', playtimeBinMax)}
                {:else}
                  {#each animationBatches(panelPoints) as pointBatch, batchIndex}
                    <g class="falling-batch" style={`--fall-delay: ${batchIndex * 45}ms`}>
                      {#each pointBatch as point}
                    <circle
                      class:exploration-point={isExploration(point.game)}
                      cx={playtimePriceX(point.game.price_no_sales)}
                      cy={playtimeY(point.game.avg_playtime_forever)}
                      r="3.5"
                      fill={color(point.game)}
                      opacity={isHighlighted(point.game) ? 1 : selectedPoint ? 0.12 : 0.75}
                      stroke={isHighlighted(point.game) ? '#172033' : 'white'}
                      stroke-width={isHighlighted(point.game) ? 1 : 0.3}
                      role="button"
                      tabindex="0"
                      aria-label={`Select ${isFeatured(point.game) ? 'featured game ' : ''}${point.game.name}, ${priceLabel(point.game)}`}
                      aria-pressed={isSelected(point.game)}
                      onclick={() => selectPoint(point.game, 'playtime')}
                      onkeydown={(event) => pointKeydown(event, point.game, 'playtime')}
                    >
                      {#if isFeatured(point.game)}<title>{point.game.name}</title>{/if}
                    </circle>
                      {/each}
                    </g>
                  {/each}
                  {#if explorationGame && panelPoints.some(({ game }) => isExploration(game))}
                    <circle class="exploration-ring" cx={playtimePriceX(explorationGame.price_no_sales)} cy={playtimeY(explorationGame.avg_playtime_forever)} r="10" aria-hidden="true" />
                  {/if}
                  {@render pointCallouts(playtimePositions, group, 'playtime')}
                {/if}
                {#if !hexbinMode && selectedPoint && panelPoints.some(({ game }) => game.app_id === selectedPoint?.game.app_id)}
                  <g class="tooltip" transform={`translate(${plotTooltipX('playtime')} ${tooltipY('playtime')})`}>
                    <rect width={tooltipWidth} height="60" rx="4" />
                    <text x="9" y="18">{selectedPoint.game.name}</text>
                    <text x="9" y="36">Price: {priceLabel(selectedPoint.game)}</text>
                    <text x="9" y="54">Playtime: {formatPlaytime(selectedPoint.game.avg_playtime_forever)}</text>
                  </g>
                {/if}
                <g class="panel-axes">
                  <line class="axis" x1="0" x2={plotWidth} y1={plotHeight} y2={plotHeight} />
                  <line class="axis" x1="0" x2="0" y1="0" y2={plotHeight} />
                  <text class="axis-label" x={plotWidth / 2} y={plotHeight + 44} text-anchor="middle">Price (USD)</text>
                  <text class="axis-label" transform={`translate(${-58} ${plotHeight / 2}) rotate(-90)`} text-anchor="middle">Average playtime (hours)</text>
                </g>
              </g>
            </svg>
          {/each}
        </div>
        {@render mergeControls('playtime', playtimeBinMax)}
      </section>

      <section bind:this={sentimentSection} class="chart-row" aria-labelledby={`${chartId}-sentiment-heading`}>
        <h3 id={`${chartId}-sentiment-heading`}>Review Count vs. Positive Reviews</h3>
        {@render analysisKey('sentiment')}
        <div class="chart-pair" class:merged={mergedRows.sentiment}>
          {#each gameGroups as group (group.id)}
            {@const panelPoints = sentimentPoints.filter(({ game }) => isIndie(game) === group.indie)}
            <svg class:non-indie={!group.indie} viewBox={`0 0 ${panelWidth} ${height}`} role="img" aria-label={`Review Count vs. Positive Reviews, ${group.label}`}>
              <g use:plotNavigation={'sentiment'} class:pan-enabled={sentimentZoom !== null} transform={`translate(${margin.left} ${margin.top})`}>
                <rect class="zoom-target" width={plotWidth} height={plotHeight} fill="transparent" />
                <text class="chart-title panel-heading" x={plotWidth / 2} y={-14} text-anchor="middle" fill={group.color}>{group.label}</text>
                <g class="panel-axes">
                  {#each sentimentTicks as tick}
                    <line class="grid-line" x1="0" x2={plotWidth} y1={sentimentY(tick)} y2={sentimentY(tick)} />
                    <text class="tick-label" x={-10} y={sentimentY(tick)} text-anchor="end" dominant-baseline="middle">{tick}%</text>
                  {/each}
                  {#each reviewCountTicks as tick}
                    <line class="grid-line" y1="0" y2={plotHeight} x1={reviewCountX(tick)} x2={reviewCountX(tick)} />
                    <text class="tick-label" x={reviewCountX(tick)} y={plotHeight + 18} text-anchor="middle">{formatReviews(tick)}</text>
                  {/each}
                </g>
                {#if hexbinMode}
                  {@render hexbinPlot(sentimentHexbins, sentimentPositions, `${chartId}-sentiment-${group.id}-hexbin`, group, 'sentiment', sentimentBinMax)}
                {:else}
                  {#each animationBatches(panelPoints) as pointBatch, batchIndex}
                    <g class="falling-batch" style={`--fall-delay: ${batchIndex * 45}ms`}>
                      {#each pointBatch as point}
                    <circle
                      class:exploration-point={isExploration(point.game)}
                      cx={reviewCountX(reviewCount(point.game))}
                      cy={sentimentY(positiveReviewPercent(point.game))}
                      r="3.5"
                      fill={color(point.game)}
                      opacity={isHighlighted(point.game) ? 1 : selectedPoint ? 0.12 : 0.75}
                      stroke={isHighlighted(point.game) ? '#172033' : 'white'}
                      stroke-width={isHighlighted(point.game) ? 1 : 0.3}
                      role="button"
                      tabindex="0"
                      aria-label={`Select ${isFeatured(point.game) ? 'featured game ' : ''}${point.game.name}, ${priceLabel(point.game)}`}
                      aria-pressed={isSelected(point.game)}
                      onclick={() => selectPoint(point.game, 'sentiment')}
                      onkeydown={(event) => pointKeydown(event, point.game, 'sentiment')}
                    >
                      {#if isFeatured(point.game)}<title>{point.game.name}</title>{/if}
                    </circle>
                      {/each}
                    </g>
                  {/each}
                  {#if explorationGame && panelPoints.some(({ game }) => isExploration(game))}
                    <circle class="exploration-ring" cx={reviewCountX(reviewCount(explorationGame))} cy={sentimentY(positiveReviewPercent(explorationGame))} r="10" aria-hidden="true" />
                  {/if}
                  {@render pointCallouts(sentimentPositions, group, 'sentiment')}
                {/if}
                {#if !hexbinMode && selectedPoint && panelPoints.some(({ game }) => game.app_id === selectedPoint?.game.app_id)}
                  <g class="tooltip" transform={`translate(${sentimentTooltipX} ${tooltipY('sentiment')})`}>
                    <rect width={tooltipWidth} height="60" rx="4" />
                    <text x="9" y="18">{selectedPoint.game.name}</text>
                    <text x="9" y="36">Reviews: {reviewCount(selectedPoint.game).toLocaleString()}</text>
                    <text x="9" y="54">Positive: {positiveReviewPercent(selectedPoint.game).toFixed(1)}%</text>
                  </g>
                {/if}
                <g class="panel-axes">
                  <line class="axis" x1="0" x2={plotWidth} y1={plotHeight} y2={plotHeight} />
                  <line class="axis" x1="0" x2="0" y1="0" y2={plotHeight} />
                  <text class="axis-label" x={plotWidth / 2} y={plotHeight + 44} text-anchor="middle">Review count (log scale)</text>
                  <text class="axis-label" transform={`translate(${-58} ${plotHeight / 2}) rotate(-90)`} text-anchor="middle">Positive reviews (%)</text>
                </g>
              </g>
            </svg>
          {/each}
        </div>
        {@render mergeControls('sentiment', sentimentBinMax)}
      </section>
    </div>
  {/if}
</section>

<style>
  :global(html:has(.hexbin-analysis)) {
    overflow-y: hidden;
    overscroll-behavior-y: none;
  }

  .plot-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 0; }
  .plot-controls button { padding: 6px 12px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #243247; font: inherit; cursor: pointer; }
  .plot-controls button:focus-visible { outline: 3px solid #0284c7; outline-offset: 2px; }

  .grid-line, .tick-label { pointer-events: none; }
  .hexbin-falling-batch { animation-duration: 720ms; }
  .falling-batch {
    animation: scatter-batch-fall 420ms cubic-bezier(0.22, 0.8, 0.35, 1) both;
    animation-delay: var(--fall-delay, 0ms);
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes scatter-batch-fall {
    from { opacity: 0; transform: translateY(-52px) scale(0.72); }
    65% { opacity: 1; transform: translateY(6px) scale(1.03); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @media (prefers-reduced-motion: reduce) {
  .falling-batch { animation: none; }
  }
  .pan-enabled .zoom-target, .pan-enabled polygon { cursor: grab; }
  .pan-enabled:global(.is-panning) :is(.zoom-target, polygon, circle[role="button"]) { cursor: grabbing; }
  circle[role="button"] { cursor: pointer; }
  circle[role="button"]:focus-visible { outline: 2px solid #172033; }
  .selection-help { font-size: 0.8rem; color: #475569; }
  .selection-info { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px; margin: 12px 0; border: 1px solid #94a3b8; border-radius: 6px; font-size: 0.85rem; }
  .selection-info button { margin-left: auto; cursor: pointer; padding: 5px 10px; }
  .price-comparisons { min-width: 0; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; color: #243247; font-size: 0.78rem; white-space: nowrap; }
  .scatter-filters {
    position: sticky;
    top: 0;
    z-index: 6;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 1.25rem;
    margin: 12px 0;
    padding: 8px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    background: #fff;
  }
  .threshold-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .threshold-heading label, .filter-label { font-weight: 700; }
  .threshold-heading, .threshold-endpoints { font-size: 0.75rem; color: #475569; }
  .threshold-heading button { margin-left: auto; padding: 3px 8px; border: 1px solid #94a3b8; border-radius: 4px; background: white; cursor: pointer; font-size: 0.75rem; }
  .threshold-slider { display: block; width: 100%; height: 1.5rem; margin: 0; accent-color: #0284c7; cursor: pointer; }
  .threshold-slider:focus-visible { outline: 2px solid #0284c7; outline-offset: 4px; }
  .threshold-endpoints { display: flex; justify-content: space-between; }
  .price-range { --thumb-diameter: 18px; position: relative; height: 1.5rem; touch-action: none; cursor: grab; }
  .price-range:active { cursor: grabbing; }
  .price-track { position: absolute; inset: 0 calc(var(--thumb-diameter) / 2); pointer-events: none; }
  .price-track::before {
    content: '';
    position: absolute;
    inset: calc(50% - 2px) 0 auto;
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(to right, #cbd5e1 0 var(--range-start), #0284c7 var(--range-start) var(--range-end), #cbd5e1 var(--range-end) 100%);
  }
  .price-range input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    appearance: none;
    background: transparent;
    pointer-events: none;
  }
  .price-range input:focus-visible { z-index: 1; }
  .price-range input::-webkit-slider-runnable-track { background: transparent; }
  .price-range input::-moz-range-track { background: transparent; }
  .price-range input::-webkit-slider-thumb {
    width: var(--thumb-diameter);
    height: var(--thumb-diameter);
    border: 2px solid #0369a1;
    border-radius: 50%;
    appearance: none;
    background: #fff;
  }
  .price-range input::-moz-range-thumb {
    box-sizing: border-box;
    width: var(--thumb-diameter);
    height: var(--thumb-diameter);
    border: 2px solid #0369a1;
    border-radius: 50%;
    background: #fff;
  }
  .price-range input:focus-visible { outline: 2px solid #0284c7; outline-offset: 2px; }
  @media (max-width: 650px) {
    .scatter-filters { grid-template-columns: 1fr; }
  }
  .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0.75rem 0 0.25rem; }
  .swatch { width: 0.7rem; height: 0.7rem; border-radius: 50%; }
  .swatch.indie { background: #ea580c; }
  .swatch.non-indie { background: #0284c7; }
  .point-count { margin-left: auto; color: #64748b !important; }
  .charts { display: grid; gap: 24px; }
  .chart-row { min-width: 0; }
  .analysis-key { display: grid; gap: 4px; margin-top: 6px; font-size: 0.78rem; text-align: center; }
  .analysis-regions { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 12px; }
  .analysis-key-label { padding: 1px 5px; border: 1px solid var(--band-stroke); border-radius: 3px; background: var(--band-fill); }
  .analysis-band { fill: var(--band-fill); stroke: var(--band-stroke); stroke-width: 1; pointer-events: none; }
  .price-band { --band-fill: #47556912; --band-stroke: #64748b99; }
  .comparison-band, .rating-band { --band-fill: #6d28d91a; --band-stroke: #6d28d9a6; }
  .review-volume-band { --band-fill: transparent; --band-stroke: #47556999; }
  .analysis-band:is(.comparison-band, .rating-band, .review-volume-band) { stroke-dasharray: 4 3; }
  .chart-row h3 { margin: 12px 0 0; color: #243247; font-size: 1rem; text-align: center; }
  .chart-pair { display: grid; grid-template-columns: repeat(2, minmax(280px, 1fr)); column-gap: 12px; overflow-x: auto; }
  .chart-pair:has(.tooltip) { overflow: visible; }
  svg { display: block; width: 100%; height: auto; font-family: inherit; overflow: visible; }
  .chart-row:has(.tooltip) { position: relative; z-index: 1; }
  .chart-pair > svg:has(.tooltip) { position: relative; z-index: 2; }
  .chart-pair > svg { transform-box: border-box; transition: transform 504ms ease; }
  .chart-pair.merged > svg { transform: translateX(calc(50% + 6px)); }
  .chart-pair.merged > svg.non-indie { transform: translateX(calc(-50% - 6px)); }
  .panel-axes, .panel-heading { pointer-events: none; }
  .panel-axes, .panel-heading { transition: opacity 308ms ease; }
  .merged .panel-heading, .merged .non-indie .panel-axes { opacity: 0; }
  .chart-pair.merged > svg.non-indie { pointer-events: none; }
  .merged .non-indie polygon, .merged .non-indie circle { pointer-events: auto; }
  .merged .non-indie .zoom-target { pointer-events: none; }
  .row-controls { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 12px; }
  .row-controls button { padding: 6px 12px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #243247; font: inherit; cursor: pointer; }
  .density-legend { display: flex; align-items: center; gap: 12px; color: #475569; font-size: 0.8rem; }
  .shared-hex-key { display: flex; align-items: center; gap: 6px; color: #475569; font-size: 0.75rem; }
  .shared-hex-key svg { width: 22px; height: 22px; flex: none; }
  .legend-spectrum { display: grid; gap: 2px; width: 132px; }
  .legend-ramp { height: 7px; border-radius: 2px; }
  .legend-range { display: flex; justify-content: space-between; }
  @media (prefers-reduced-motion: reduce) {
    .chart-pair > svg, .panel-axes, .panel-heading { transition: none; }
  }
  .chart-title { font-size: 12px; font-weight: 700; }
  .grid-line { stroke: #e2e8f0; stroke-width: 1; }
  .axis { stroke: #64748b; stroke-width: 1; }
  .tick-label { fill: #64748b; font-size: 10px; }
  .axis-label { fill: #243247; font-size: 11px; }
  .tooltip { pointer-events: none; }
  .featured-callouts, .featured-callouts circle:is(.callout-dot, .callout-halo) { pointer-events: none; }
  .featured-callouts line { stroke-width: 1.5; }
  .featured-callouts circle { stroke: white; stroke-width: 1; }
  .featured-callouts text { font: 600 12px system-ui, sans-serif; fill: #172033; paint-order: stroke; stroke: white; stroke-width: 3; stroke-linejoin: round; }
  .featured-callouts .callout-halo { fill: white; fill-opacity: 0.9; stroke: #172033; stroke-width: 1.5; }
  .emphasized-callout text { font-size: 13px; font-weight: 700; }
  .muted-callout { opacity: 0.37; }
  .tooltip rect { fill: #d1d5db; stroke: #94a3b8; stroke-width: 1; }
  .tooltip text { fill: #172033; font-size: 11px; }
  .tooltip text:first-of-type { font-weight: 700; }
  .exploration-point { fill: #16a34a; stroke: #166534; stroke-width: 2.5; }
  .exploration-ring { fill: none; stroke: #16a34a; stroke-width: 4; stroke-dasharray: 8 4; filter: drop-shadow(0 0 2px #fff) drop-shadow(0 0 2px #16a34a); pointer-events: none; }
  .exploration-ring.game-marker { fill: transparent; pointer-events: all; cursor: help; }
  .game-marker:is(:hover, :focus-visible) { stroke-dasharray: none; }
  .game-tooltip { display: none; pointer-events: none; }
  .game-marker:is(:hover, :focus-visible) + .game-tooltip { display: block; }
  .game-tooltip div { display: grid; padding: 5px 8px; background: white; border: 2px solid #15803d; border-radius: 5px; font-size: 12px; line-height: 15px; }
  .game-tooltip strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  @media (max-width: 900px) {
    .point-count { margin-left: 0; }
  }
</style>
