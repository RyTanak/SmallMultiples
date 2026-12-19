<script lang="ts">
  import * as d3 from 'd3';
  import type { SteamGame } from '../../types';

  type Props = { games: SteamGame[]; width?: number; height?: number; messageIndex?: number; explorationGame?: SteamGame | null };
  type Dimension = 'price' | 'medianPlaytime' | 'genre' | 'reviews' | 'sentiment';

  let { games, width = 760, height = 500, messageIndex = 0, explorationGame = null }: Props = $props();

  // Raise this value to show fewer games, or lower it to include more.
  const MIN_TOTAL_REVIEWS = 10_000;
  const MAX_GAMES = 140;
  const dimensions: Dimension[] = ['price', 'medianPlaytime', 'genre', 'reviews', 'sentiment'];
  const dimensionLabels: Record<Dimension, string> = {
    price: 'Price (USD)',
    medianPlaytime: 'Median playtime (hours)',
    genre: 'Genre',
    reviews: 'Reviews',
    sentiment: 'Positive sentiment'
  };
  const annotationTexts = {
    price: 'Price range from $0 to $30',
    sentiment: 'Positive sentiment from 80%'
  };
  const margin = { top: 62, right: 34, bottom: 28, left: 170 };
  const innerHeight = $derived(height - margin.top - margin.bottom);

  const totalReviews = (game: SteamGame) => game.positive_reviews + game.negative_reviews;
  const isIndie = (game: SteamGame) =>
    [...game.genres, ...game.tags].some((value) => value.trim().toLowerCase() === 'indie');
  const primaryGenre = (game: SteamGame) => game.genres[0] ?? game.tags[0] ?? 'Unknown';
  const hours = (minutes: number) => minutes / 60;

  const subset = $derived.by(() => {
    const ranked = games
      .filter((game) => totalReviews(game) >= MIN_TOTAL_REVIEWS)
      .sort((a, b) => totalReviews(b) - totalReviews(a))
      .slice(0, MAX_GAMES);
    return [...ranked, ...(explorationGame && !ranked.some((game) => game.app_id === explorationGame.app_id) ? [explorationGame] : [])];
  });
  const genreDomain = $derived(
    [...new Set(subset.map(primaryGenre))].sort((a, b) => a.localeCompare(b))
  );
  const maxPrice = $derived(Math.max(30, d3.max(subset, (game) => game.price_no_sales) ?? 1));
  const maxPlaytime = $derived(Math.max(1, d3.max(subset, (game) => hours(game.median_playtime)) ?? 1));
  const maxReviews = $derived(Math.max(1, d3.max(subset, totalReviews) ?? MIN_TOTAL_REVIEWS));
  const minReviews = $derived(Math.max(1, Math.min(MIN_TOTAL_REVIEWS, ...(explorationGame ? [totalReviews(explorationGame)] : []))));
  const priceScale = $derived(
    d3.scaleLinear().domain([0, maxPrice]).nice().range([innerHeight, 0])
  );
  const playtimeScale = $derived(
    d3.scaleLinear().domain([0, maxPlaytime]).nice().range([innerHeight, 0])
  );
  const genreScale = $derived(
    d3.scalePoint<string>().domain(genreDomain).range([innerHeight, 0]).padding(0.4)
  );
  const reviewsScale = $derived(
    d3.scaleLog().domain([minReviews, maxReviews]).range([innerHeight, 0])
  );
  const sentimentScale = $derived(d3.scaleLinear().domain([0, 1]).range([innerHeight, 0]));
  const xScale = $derived(
    d3.scalePoint<Dimension>().domain(dimensions).range([margin.left, width - margin.right])
  );
  type AxisRange = { min: number; max: number };
  type AxisRanges = Record<Dimension, AxisRange>;

  const dimensionBounds = $derived.by(() => {
    const bounds = {} as AxisRanges;
    for (const dimension of dimensions) {
      if (dimension === 'genre') {
        bounds[dimension] = { min: 0, max: Math.max(0, genreDomain.length - 1) };
      } else if (dimension === 'price') {
        bounds[dimension] = { min: 0, max: maxPrice };
      } else if (dimension === 'medianPlaytime') {
        bounds[dimension] = { min: 0, max: maxPlaytime };
      } else if (dimension === 'reviews') {
        bounds[dimension] = { min: minReviews, max: maxReviews };
      } else {
        bounds[dimension] = { min: 0, max: 1 };
      }
    }
    return bounds;
  });

  let rangeFilters = $state<AxisRanges>({
    price: { min: 0, max: 1 },
    medianPlaytime: { min: 0, max: 1 },
    genre: { min: 0, max: 0 },
    reviews: { min: MIN_TOTAL_REVIEWS, max: 1 },
    sentiment: { min: 0, max: 1 }
  });
  let filtersInitialized = $state(false);
  let priceAnnotationApplied = $state(false);
  let sentimentAnnotationApplied = $state(false);

  $effect(() => {
    const bounds = dimensionBounds;
    if (!filtersInitialized) {
      rangeFilters = Object.fromEntries(
        dimensions.map((dimension) => [dimension, { ...bounds[dimension] }])
      ) as AxisRanges;
      filtersInitialized = true;
    }
    if (messageIndex === 1 && !priceAnnotationApplied) {
      rangeFilters.price = { min: bounds.price.min, max: Math.min(30, bounds.price.max) };
      priceAnnotationApplied = true;
    }
    if (messageIndex === 2 && !sentimentAnnotationApplied) {
      rangeFilters.sentiment = { min: 0.8, max: 1 };
      sentimentAnnotationApplied = true;
    }
  });

  const filterValue = (game: SteamGame, dimension: Dimension) => {
    switch (dimension) {
      case 'price': return game.price_no_sales;
      case 'medianPlaytime': return hours(game.median_playtime);
      case 'genre': return genreDomain.indexOf(primaryGenre(game));
      case 'reviews': return totalReviews(game);
      case 'sentiment': return sentiment(game);
    }
  };

  const isWithinFilters = (game: SteamGame) =>
    game.app_id === explorationGame?.app_id || dimensions.every((dimension) => {
      const value = filterValue(game, dimension);
      const range = rangeFilters[dimension];
      return value >= range.min && value <= range.max;
    });

  const filteredGames = $derived.by(() =>
    subset.filter(isWithinFilters).sort((a, b) => totalReviews(b) - totalReviews(a))
  );
  const filteredIndiePercent = $derived(filteredGames.length > 0 ? filteredGames.filter(isIndie).length / filteredGames.length : 0);
  const totalIndieGames = $derived(subset.filter(isIndie).length);
  const totalNonIndieGames = $derived(subset.filter((game) => !isIndie(game)).length);
  const filteredIndieCoverage = $derived(
    totalIndieGames > 0 ? filteredGames.filter(isIndie).length / totalIndieGames : 0
  );
  const filteredNonIndieCoverage = $derived(
    totalNonIndieGames > 0 ? filteredGames.filter((game) => !isIndie(game)).length / totalNonIndieGames : 0
  );
  const hasActiveFilters = $derived(
    dimensions.some((dimension) => {
      const range = rangeFilters[dimension];
      const bounds = dimensionBounds[dimension];
      return range.min > bounds.min || range.max < bounds.max;
    })
  );

  const updateRange = (dimension: Dimension, side: 'min' | 'max', value: number) => {
    const bounds = dimensionBounds[dimension];
    const current = rangeFilters[dimension];
    const nextValue = Math.max(bounds.min, Math.min(bounds.max, value));
    rangeFilters[dimension] = side === 'min'
      ? { min: Math.min(nextValue, current.max), max: current.max }
      : { min: current.min, max: Math.max(nextValue, current.min) };
  };

  const rangeY = (dimension: Dimension, value: number) =>
    dimension === 'genre'
      ? tickY(dimension, genreDomain[value] ?? genreDomain[0] ?? '')
      : tickY(dimension, value);

  const valueAtChartY = (dimension: Dimension, chartY: number) => {
    if (dimension === 'genre') {
      return genreDomain.reduce((closest, _, index) =>
        Math.abs(rangeY(dimension, index) - chartY) < Math.abs(rangeY(dimension, closest) - chartY)
          ? index
          : closest, 0);
    }
    const localY = chartY - margin.top;
    if (dimension === 'price') return priceScale.invert(localY);
    if (dimension === 'medianPlaytime') return playtimeScale.invert(localY);
    if (dimension === 'reviews') return reviewsScale.invert(localY);
    return sentimentScale.invert(localY);
  };

  let activeRangeDrag = $state<{ dimension: Dimension; side: 'min' | 'max' } | null>(null);

  const startRangeDrag = (event: PointerEvent, dimension: Dimension, side: 'min' | 'max') => {
    activeRangeDrag = { dimension, side };
    const svg = (event.currentTarget as SVGCircleElement).ownerSVGElement;
    svg?.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const handleRangePointerMove = (event: PointerEvent) => {
    if (!activeRangeDrag) return;
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const chartY = Math.max(
      margin.top,
      Math.min(height - margin.bottom, (event.clientY - rect.top) * (height / rect.height))
    );
    updateRange(activeRangeDrag.dimension, activeRangeDrag.side, valueAtChartY(activeRangeDrag.dimension, chartY));
  };

  const endRangeDrag = (event: PointerEvent) => {
    if (activeRangeDrag) {
      const svg = event.currentTarget as SVGSVGElement;
      if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    }
    activeRangeDrag = null;
  };

  let hoveredGame = $state<SteamGame | null>(null);

  const sentiment = (game: SteamGame) => {
    const reviews = totalReviews(game);
    return reviews > 0 ? game.positive_reviews / reviews : 0;
  };

  const yValue = (game: SteamGame, dimension: Dimension) => {
    switch (dimension) {
      case 'price':
        return margin.top + priceScale(game.price_no_sales);
      case 'medianPlaytime':
        return margin.top + playtimeScale(hours(game.median_playtime));
      case 'genre':
        return margin.top + (genreScale(primaryGenre(game)) ?? innerHeight);
      case 'reviews':
        return margin.top + reviewsScale(Math.max(1, totalReviews(game)));
      case 'sentiment':
        return margin.top + sentimentScale(sentiment(game));
    }
  };

  const pathFor = (game: SteamGame) =>
    d3
      .line<Dimension>()
      .x((dimension) => xScale(dimension) ?? 0)
      .y((dimension) => yValue(game, dimension))(
        dimensions
      ) ?? '';

  const tickValues = (dimension: Dimension): (number | string)[] => {
    switch (dimension) {
      case 'price':
        return priceScale.ticks(5);
      case 'medianPlaytime':
        return playtimeScale.ticks(5);
      case 'genre':
        return genreDomain;
      case 'reviews':
        return reviewsScale.ticks(5);
      case 'sentiment':
        return sentimentScale.ticks(5);
    }
  };

  const tickY = (dimension: Dimension, value: number | string) => {
    switch (dimension) {
      case 'price':
        return margin.top + priceScale(Number(value));
      case 'medianPlaytime':
        return margin.top + playtimeScale(Number(value));
      case 'genre':
        return margin.top + (genreScale(String(value)) ?? innerHeight);
      case 'reviews':
        return margin.top + reviewsScale(Number(value));
      case 'sentiment':
        return margin.top + sentimentScale(Number(value));
    }
  };

  const tickLabel = (dimension: Dimension, value: number | string) => {
    if (dimension === 'genre') return String(value);
    if (dimension === 'price') return `$${Number(value).toFixed(0)}`;
    if (dimension === 'medianPlaytime') return `${Number(value).toFixed(0)}h`;
    if (dimension === 'reviews') return d3.format('.2s')(Number(value));
    return d3.format('.0%')(Number(value));
  };
</script>

<section class="parallel-coordinates">
  <div class="heading">
    <div>
      <h2>Popular games across price, playtime, and sentiment</h2>
      <p class="subtitle">
        {subset.length} games, including the explored game
      </p>
    </div>
    <div class="legend"><span class="legend-line indie"></span> Indie <span class="legend-line"></span> Other</div>
  </div>

  <div class="chart-layout">
  <svg {width} {height} role="application" aria-label="Parallel coordinates chart of popular Steam games" onpointermove={handleRangePointerMove} onpointerup={endRangeDrag} onpointercancel={endRangeDrag}>
    {#each dimensions as dimension}
      {@const axisX = xScale(dimension) ?? 0}
      <line class="axis" x1={axisX} x2={axisX} y1={margin.top} y2={height - margin.bottom} />
      <text class="axis-label" x={axisX} y={margin.top - 32} text-anchor="middle">
        {dimensionLabels[dimension]}
      </text>
      {#each tickValues(dimension) as value}
        {@const y = tickY(dimension, value)}
        <line class="tick-line" x1={axisX - 4} x2={axisX + 4} y1={y} y2={y} />
        <text class="tick-label" x={axisX + 8} y={y + 3}>{tickLabel(dimension, value)}</text>
      {/each}
    {/each}

    {#if messageIndex === 1}
      {@const priceAxisX = xScale('price') ?? 0}
      {@const priceTop = tickY('price', 30)}
      {@const priceBottom = tickY('price', 0)}
      <g class="annotation" aria-label="Price range from zero to thirty dollars">
        <path class="annotation-bracket" d={`M ${priceAxisX - 8} ${priceTop} H ${priceAxisX - 18} V ${priceBottom} H ${priceAxisX - 8}`} />
        <text class="annotation-label" x={priceAxisX - 24} y={(priceTop + priceBottom) / 2} text-anchor="end">{annotationTexts.price}</text>
      </g>
    {:else if messageIndex === 2}
      {@const sentimentAxisX = xScale('sentiment') ?? 0}
      {@const sentimentTop = tickY('sentiment', 1)}
      {@const sentimentBottom = tickY('sentiment', 0.8)}
      <g class="annotation" aria-label="Positive sentiment range from eighty to one hundred percent">
        <path class="annotation-bracket" d={`M ${sentimentAxisX + 8} ${sentimentTop} H ${sentimentAxisX + 18} V ${sentimentBottom} H ${sentimentAxisX + 8}`} />
        <text class="annotation-label" x={sentimentAxisX + 24} y={(sentimentTop + sentimentBottom) / 2}>{annotationTexts.sentiment}</text>
      </g>
    {/if}

    {#each subset as game (game.app_id)}
      <path
        d={pathFor(game)}
        class:indie-line={isIndie(game)}
        class:exploration-line={explorationGame?.app_id === game.app_id}
        class:hovered={hoveredGame?.app_id === game.app_id}
        class:dimmed={hoveredGame !== null && hoveredGame.app_id !== game.app_id}
        class:filtered-out={!isWithinFilters(game)}
        onmouseenter={() => (hoveredGame = game)}
        onmouseleave={() => (hoveredGame = null)}
        role="img"
        aria-label={game.name}
      >
        <title>{game.name}</title>
      </path>
    {/each}

    {#each dimensions as dimension}
      {@const axisX = xScale(dimension) ?? 0}
      {@const bounds = dimensionBounds[dimension]}
      {@const range = rangeFilters[dimension]}
      {@const minY = rangeY(dimension, range.min)}
      {@const maxY = rangeY(dimension, range.max)}
      <line class="range-selection" x1={axisX} x2={axisX} y1={maxY} y2={minY} />
      <circle class="range-handle" role="slider" tabindex="0" aria-label={`${dimensionLabels[dimension]} minimum`} aria-valuemin={bounds.min} aria-valuemax={bounds.max} aria-valuenow={range.min} cx={axisX} cy={minY} r="6" onpointerdown={(event) => startRangeDrag(event, dimension, 'min')}>
        <title>Minimum {dimensionLabels[dimension]}: {dimension === 'genre' ? genreDomain[range.min] : range.min}</title>
      </circle>
      <circle class="range-handle" role="slider" tabindex="0" aria-label={`${dimensionLabels[dimension]} maximum`} aria-valuemin={bounds.min} aria-valuemax={bounds.max} aria-valuenow={range.max} cx={axisX} cy={maxY} r="6" onpointerdown={(event) => startRangeDrag(event, dimension, 'max')}>
        <title>Maximum {dimensionLabels[dimension]}: {dimension === 'genre' ? genreDomain[range.max] : range.max}</title>
      </circle>
    {/each}
  </svg>

  <aside class="chart-side-panel">
    {#if filtersInitialized && hasActiveFilters}
      <div class="filtered-games" aria-live="polite">
        <h3>{filteredGames.length} matching {filteredGames.length === 1 ? 'game' : 'games'}</h3>
        <p>Indie games: {d3.format('.1%')(filteredIndiePercent)} of matches.</p>
        <p>Within intervals: {d3.format('.1%')(filteredIndieCoverage)} of chart indie games, {d3.format('.1%')(filteredNonIndieCoverage)} of chart non-indie games.</p>
        {#if filteredGames.length > 0}
          <div class="game-list">
            {#each filteredGames as game (game.app_id)}
              <button class="game-list-item" type="button" onmouseenter={() => (hoveredGame = game)} onmouseleave={() => (hoveredGame = null)}>
                <strong>{game.name}</strong>
                <span>{primaryGenre(game)} · {isIndie(game) ? 'Indie' : 'Other'}</span>
              </button>
            {/each}
          </div>
        {:else}
          <p>No games match all selected intervals.</p>
        {/if}
      </div>
    {/if}
  </aside>
  </div>

  <div class="selection" aria-live="polite">
    {#if hoveredGame}
      {#if hoveredGame.header_image}
        <img class="hovered-game-image" src={hoveredGame.header_image} alt={`${hoveredGame.name} header image`} />
      {/if}
      <strong>{hoveredGame.name}</strong>
      <span>{primaryGenre(hoveredGame)} · {isIndie(hoveredGame) ? 'Indie' : 'Other'}</span>
      <span>${hoveredGame.price_no_sales.toFixed(2)} · {hours(hoveredGame.median_playtime).toFixed(1)}h playtime · {d3.format(',')(totalReviews(hoveredGame))} reviews · {d3.format('.1%')(sentiment(hoveredGame))} positive</span>
    {:else}
      <span>Hover over a line or drag an axis handle to filter games.</span>
    {/if}
  </div>
</section>

<style>
  .parallel-coordinates {
    min-width: 0;
    overflow-x: clip;
  }

  .heading {
    align-items: end;
    display: flex;
    gap: 1rem;
    justify-content: space-between;
  }

  h2 {
    margin-bottom: 0.2rem;
  }

  .subtitle {
    color: #64748b;
    font-size: 0.82rem;
    margin: 0;
  }

  .legend {
    color: #64748b;
    font-size: 0.78rem;
    white-space: nowrap;
  }

  .legend-line {
    border-top: 1px solid #94a3b8;
    display: inline-block;
    margin: 0 0.25rem 0 0.65rem;
    vertical-align: middle;
    width: 1.4rem;
  }

  .legend-line.indie {
    border-top: 3px solid #f97316;
  }

  svg {
    display: block;
    height: auto;
    max-width: 100%;
    overflow: visible;
  }

  .chart-side-panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }

  .filtered-games {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 0.35rem;
    display: flex;
    flex: 0 0 18rem;
    flex-direction: column;
    max-height: 18rem;
    min-height: 0;
    overflow: hidden;
    padding: 0.55rem 0.65rem;
  }

  .filtered-games h3 {
    color: #0f172a;
    font-size: 0.85rem;
    margin: 0 0 0.4rem;
  }

  .filtered-games p {
    color: #64748b;
    margin: 0;
  }

  .game-list {
    display: grid;
    flex: 1;
    gap: 0.25rem;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .game-list-item {
    background: #fff;
    border: 1px solid #e2e8f0;
    color: #475569;
    cursor: pointer;
    display: grid;
    gap: 0.1rem;
    padding: 0.35rem 0.45rem;
    text-align: left;
  }

  .game-list-item:hover {
    border-color: #94a3b8;
  }

  .game-list-item strong {
    color: #0f172a;
  }

  .game-list-item span {
    font-size: 0.72rem;
  }
  .chart-layout {
    align-items: stretch;
    display: grid;
    gap: 1rem;
    grid-template-columns: minmax(0, 1fr) minmax(220px, 0.34fr);
    margin-top: 0.75rem;
  }

  .range-selection {
    stroke: #0f172a;
    stroke-width: 5;
    stroke-linecap: round;
    opacity: 0.35;
    pointer-events: none;
  }

  .range-handle {
    fill: #fff;
    stroke: #0f172a;
    stroke-width: 2;
    cursor: ns-resize;
  }

  .range-handle:hover {
    fill: #fed7aa;
  }
  .axis {
    stroke: #475569;
    stroke-width: 1.2;
  }

  .tick-line {
    stroke: #475569;
  }

  .tick-label,
  .axis-label {
    fill: #475569;
    font-size: 10px;
  }

  .axis-label {
    font-size: 11px;
    font-weight: 650;
  }

  .annotation-bracket {
    fill: none;
    opacity: 1;
    stroke: #dc2626;
    stroke-width: 3;
  }

  .annotation-label {
    fill: #b91c1c;
    font-size: 12px;
    font-weight: 700;
  }

  path {
    cursor: pointer;
    fill: none;
    opacity: 0.28;
    stroke: #64748b;
    stroke-width: 1;
    transition: opacity 120ms ease, stroke 120ms ease, stroke-width 120ms ease;
  }

  path.indie-line {
    opacity: 0.62;
    stroke: #f97316;
    stroke-width: 2.4;
  }

  path.hovered {
    opacity: 1;
    stroke: #0f172a;
    stroke-width: 3.2;
  }

  path.hovered.indie-line {
    stroke: #ea580c;
    stroke-width: 4;
  }

  path.exploration-line {
    opacity: 1;
    stroke: #16a34a;
    stroke-width: 4;
    stroke-dasharray: 6 3;
  }

  path.dimmed {
    opacity: 0.06;
  }

  path.filtered-out {
    opacity: 0.05;
  }

  .selection {
    align-items: flex-start;
    background: #f8fafc;
    border-left: 3px solid #94a3b8;
    border-radius: 0.35rem;
    box-sizing: border-box;
    color: #475569;
    display: flex;
    flex-direction: column;
    flex-wrap: wrap;
    gap: 0.45rem;
    justify-content: center;
    margin-top: 0.75rem;
    min-height: 0;
    overflow: hidden;
    width: 100%;
    padding: 0.45rem 0.65rem;
  }

  .selection strong {
    color: #0f172a;
  }

  .hovered-game-image {
    align-self: flex-start;
    border-radius: 0.25rem;
    box-shadow: 0 1px 3px #0f172a33;
    display: block;
    height: 5rem;
    object-fit: cover;
    width: 12rem;
  }

  @media (max-width: 850px) {
    .chart-layout {
      display: block;
    }

    .selection {
      margin-top: 0.75rem;
      min-height: 3.3rem;
    }

    .hovered-game-image {
      align-self: flex-start;
      max-width: 100%;
    }
  }</style>
