<script lang="ts">
  import * as d3 from 'd3';
  import type { SteamGame } from '../../types';

  type Props = { games: SteamGame[]; width?: number; height?: number; showTrendLines?: boolean; messageIndex?: number; explorationGame?: SteamGame | null };
  type Category = 'indie' | 'nonIndie';
  type PriceBand = { price: number; game: SteamGame };
  type YearSummary = { year: number; indie: PriceBand[]; nonIndie: PriceBand[] };
  type PricePoint = { year: number; price: number };
  type DotDefinition = { category: Category; rank: number; points: PricePoint[] };
  type DotPoint = PricePoint & { category: Category; rank: number; overlap: boolean; sameRankOverlap: boolean };
  type TrendLine = { category: Category; startYear: number; endYear: number; startPrice: number; endPrice: number };

  let { games, width = 760, height = 430, showTrendLines = false, messageIndex = 0, explorationGame = null }: Props = $props();

  // Raise this value to show fewer games, or lower it to include more.
  const MIN_TOTAL_REVIEWS = 3_000;
  // Prices within this amount are grouped into the same price band.
  const PRICE_MATCH_MARGIN = 0.5;
  const TOP_PRICE_BANDS = 3;
  const TREND_START_YEAR = 2015;
  const categories: Category[] = ['indie', 'nonIndie'];
  const ranks = [0, 1, 2];
  const margin = { top: 28, right: 28, bottom: 54, left: 60 };
  const totalReviews = (game: SteamGame) => game.positive_reviews + game.negative_reviews;
  const isIndie = (game: SteamGame) =>
    [...game.genres, ...game.tags].some((value) => value.trim().toLowerCase() === 'indie');
  const sentiment = (game: SteamGame) => {
    const reviews = totalReviews(game);
    return reviews > 0 ? game.positive_reviews / reviews : 0;
  };

  const subset = $derived.by(() => {
    const ranked = games.filter(
      (game) => totalReviews(game) >= MIN_TOTAL_REVIEWS && game.release_date !== null
    );
    if (
      explorationGame?.release_date &&
      !ranked.some((game) => game.app_id === explorationGame.app_id)
    ) {
      return [...ranked, explorationGame];
    }
    return ranked;
  });

  const buildPriceBands = (categoryGames: SteamGame[]) => {
    const sortedGames = [...categoryGames].sort((a, b) => a.price_no_sales - b.price_no_sales);
    const bands: SteamGame[][] = [];

    sortedGames.forEach((game) => {
      const currentBand = bands[bands.length - 1];
      const currentBandMax = currentBand ? currentBand[currentBand.length - 1].price_no_sales : null;
      if (currentBand && currentBandMax !== null && game.price_no_sales - currentBandMax <= PRICE_MATCH_MARGIN + 1e-9) {
        currentBand.push(game);
      } else {
        bands.push([game]);
      }
    });

    const summarizeBand = (band: SteamGame[]): PriceBand => {
        const priceCounts = new Map<number, number>();
        const priceReviews = new Map<number, number>();
        band.forEach((game) => {
          priceCounts.set(game.price_no_sales, (priceCounts.get(game.price_no_sales) ?? 0) + 1);
          priceReviews.set(game.price_no_sales, (priceReviews.get(game.price_no_sales) ?? 0) + totalReviews(game));
        });
        const price = [...priceCounts.keys()].sort(
          (a, b) =>
            (priceCounts.get(b) ?? 0) - (priceCounts.get(a) ?? 0) ||
            (priceReviews.get(b) ?? 0) - (priceReviews.get(a) ?? 0) ||
            a - b
        )[0];
        const game = band.reduce((mostReviewed, candidate) =>
          totalReviews(candidate) > totalReviews(mostReviewed) ? candidate : mostReviewed
        );
        return { price, game };
    };
    const orderedBands = bands.sort(
      (a, b) =>
        b.length - a.length ||
        d3.sum(b, totalReviews) - d3.sum(a, totalReviews) ||
        d3.min(a, (game) => game.price_no_sales)! - d3.min(b, (game) => game.price_no_sales)!
    );
    const selectedBands = orderedBands.slice(0, TOP_PRICE_BANDS).map(summarizeBand);

    if (selectedBands.length >= TOP_PRICE_BANDS) return selectedBands;

    const usedPrices = new Set(selectedBands.map((band) => band.price));
    const fallbackPrices = [...new Set(categoryGames.map((game) => game.price_no_sales))]
      .filter((price) => !usedPrices.has(price))
      .sort(
        (a, b) =>
          categoryGames.filter((game) => game.price_no_sales === b).length -
            categoryGames.filter((game) => game.price_no_sales === a).length ||
          d3.sum(categoryGames.filter((game) => game.price_no_sales === b), totalReviews) -
            d3.sum(categoryGames.filter((game) => game.price_no_sales === a), totalReviews) ||
          a - b
      )
      .slice(0, TOP_PRICE_BANDS - selectedBands.length);

    return [
      ...selectedBands,
      ...fallbackPrices.map((price) => summarizeBand(categoryGames.filter((game) => game.price_no_sales === price)))
    ];
  };

  const yearSummaries = $derived.by(() => {
    const years = [...new Set(subset.map((game) => game.release_date!.getFullYear()))].sort(
      (a, b) => a - b
    );
    return years.map((year): YearSummary => {
      const yearGames = subset.filter((game) => game.release_date!.getFullYear() === year);
      return {
        year,
        indie: buildPriceBands(yearGames.filter(isIndie)),
        nonIndie: buildPriceBands(yearGames.filter((game) => !isIndie(game)))
      };
    });
  });

  const years = $derived([
    ...new Set([
      ...yearSummaries.map((summary) => summary.year),
      ...(explorationGame?.release_date ? [explorationGame.release_date.getFullYear()] : [])
    ])
  ].sort((a, b) => a - b));
  const maxPrice = $derived(
    Math.max(
      1,
      d3.max(yearSummaries, (summary) =>
        d3.max([...summary.indie, ...summary.nonIndie], (band) => band.price)
      ) ?? 1,
      explorationGame?.price_no_sales ?? 0
    )
  );
  const xScale = $derived(d3.scalePoint<number>().domain(years).range([margin.left, width - margin.right]));
  const yScale = $derived(
    d3.scaleLinear().domain([0, maxPrice]).nice().range([height - margin.bottom, margin.top])
  );
  const dotDefinitions = $derived.by(() =>
    categories.flatMap((category) =>
      ranks.map((rank): DotDefinition => {
        const points = yearSummaries.flatMap((summary) => {
          const band = summary[category][rank];
          return band ? [{ year: summary.year, price: band.price }] : [];
        });
        return { category, rank, points };
      })
    )
  );
  const dotPoints = $derived.by(() => {
    const points = dotDefinitions.flatMap((definition) =>
      definition.points.map((point) => ({ ...point, category: definition.category, rank: definition.rank }))
    );
    return points
      .map((point): DotPoint => ({
        ...point,
        overlap: points.some(
          (other) =>
            other !== point &&
            other.category !== point.category &&
            other.year === point.year &&
            Math.abs(other.price - point.price) <= PRICE_MATCH_MARGIN + 1e-9
        ),
        sameRankOverlap: points.some(
          (other) =>
            other !== point &&
            other.category !== point.category &&
            other.rank === point.rank &&
            other.year === point.year &&
            Math.abs(other.price - point.price) <= PRICE_MATCH_MARGIN + 1e-9
        )
      }))
      .sort((a, b) => a.rank - b.rank);
  });
  const explorationPoint = $derived(
    explorationGame?.release_date
      ? { year: explorationGame.release_date.getFullYear(), price: explorationGame.price_no_sales }
      : null
  );
  const trendLines = $derived.by(() =>
    categories.flatMap((category): TrendLine[] => {
      const points = dotPoints.filter((point) => point.category === category && point.year >= TREND_START_YEAR);
      if (points.length < 2) return [];

      const meanYear = d3.mean(points, (point) => point.year)!;
      const meanPrice = d3.mean(points, (point) => point.price)!;
      const slope =
        d3.sum(points, (point) => (point.year - meanYear) * (point.price - meanPrice)) /
        d3.sum(points, (point) => (point.year - meanYear) ** 2);
      const intercept = meanPrice - slope * meanYear;
      const startYear = d3.min(points, (point) => point.year)!;
      const endYear = d3.max(points, (point) => point.year)!;

      return [{
        category,
        startYear,
        endYear,
        startPrice: intercept + slope * startYear,
        endPrice: intercept + slope * endYear
      }];
    })
  );
  const tickYears = $derived(
    years.filter((_, index) => index % Math.max(1, Math.ceil(years.length / 10)) === 0)
  );
  let hoveredYear = $state<number | null>(null);
  const hoveredSummary = $derived(
    hoveredYear === null ? null : yearSummaries.find((summary) => summary.year === hoveredYear) ?? null
  );

  const bandFor = (summary: YearSummary | null, category: Category, rank: number) =>
    summary?.[category][rank] ?? null;
  const handleDotHover = (year: number) => {
    hoveredYear = year;
  };
  const clearHover = () => {
    hoveredYear = null;
  };

  const formatReviews = d3.format(',');
  const formatPrice = d3.format('$,.2f');
  const formatSentiment = d3.format('.1%');
  const categoryLabel = (category: Category) => (category === 'indie' ? 'Indie' : 'Non-indie');
  const dotRadius = (rank: number) => 6 - rank * 1.25;
</script>

<section class="price-trend">
  <h2>Top game price bands by release year</h2>
  <p class="subtitle">
    {subset.length} games with at least {formatReviews(MIN_TOTAL_REVIEWS)} total reviews; similar prices within {formatPrice(PRICE_MATCH_MARGIN)} are grouped.
  </p>

  <div class="chart-layout">
  <div class="chart-panel">
  <svg {width} {height} aria-label={`Dot chart of the top three indie and non-indie price bands by year${showTrendLines ? ' with best-fit trends from 2015 onward' : ''}`}>
    {#each yScale.ticks(5) as tick}
      <line class="grid-line" x1={margin.left} x2={width - margin.right} y1={yScale(tick)} y2={yScale(tick)} />
      <text class="tick-label" x={margin.left - 8} y={yScale(tick) + 4} text-anchor="end">{formatPrice(tick)}</text>
    {/each}
    {#each tickYears as year}
      {@const x = xScale(year) ?? 0}
      <line class="year-tick" x1={x} x2={x} y1={height - margin.bottom} y2={height - margin.bottom + 5} />
      <text class="tick-label" x={x} y={height - margin.bottom + 20} text-anchor="middle">{year}</text>
    {/each}
    <line class="axis" x1={margin.left} x2={width - margin.right} y1={height - margin.bottom} y2={height - margin.bottom} />
    <line class="axis" x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} />

    {#if showTrendLines}
      {#each trendLines as trendLine}
        {@const startX = xScale(trendLine.startYear) ?? margin.left}
        {@const endX = xScale(trendLine.endYear) ?? width - margin.right}
        <line
          class={`trend-line ${trendLine.category}-trend-line`}
          x1={startX}
          x2={endX}
          y1={yScale(trendLine.startPrice)}
          y2={yScale(trendLine.endPrice)}
          aria-label={`${categoryLabel(trendLine.category)} best-fit trend from ${TREND_START_YEAR} onward`}
        >
          <title>{categoryLabel(trendLine.category)} best-fit trend from {TREND_START_YEAR} onward</title>
        </line>
      {/each}
    {/if}

    {#each dotPoints as dot (`${dot.category}-${dot.rank}-${dot.year}`)}
        <circle
          class:dimmed-dot={hoveredYear !== null && hoveredYear !== dot.year}
          class:selected-dot={hoveredYear === dot.year}
          class:overlap-dot={dot.sameRankOverlap}
          class:overlap-focus={messageIndex === 2 && dot.overlap}
          class={`dot ${dot.category}-dot rank-${dot.rank + 1}`}
          cx={xScale(dot.year)}
          cy={yScale(dot.price)}
          r={dotRadius(dot.rank)}
          onmouseenter={() => handleDotHover(dot.year)}
          onmouseleave={clearHover}
          role="img"
          aria-label={`${categoryLabel(dot.category)}, price band ${dot.rank + 1}, ${dot.year}`}
        >
          <title>{dot.overlap ? 'Overlapping indie and non-indie dots: ' : ''}{categoryLabel(dot.category)}, price band {dot.rank + 1}, {dot.year}: {formatPrice(dot.price)}</title>
        </circle>
    {/each}

    {#if explorationPoint}
      <circle class="exploration-dot" cx={xScale(explorationPoint.year)} cy={yScale(explorationPoint.price)} r="8" role="img" aria-label={`${explorationGame?.name} exploration point`}>
        <title>{explorationGame?.name}: {formatPrice(explorationPoint.price)} in {explorationPoint.year}</title>
      </circle>
    {/if}

    <text class="axis-label" x={width / 2} y={height - 5} text-anchor="middle">Release year</text>
    <text class="axis-label" transform={`translate(14 ${height / 2}) rotate(-90)`} text-anchor="middle">Price (USD)</text>
  </svg>

  <div class="legend">
  <span class="legend-dot indie-dot rank-1"></span> Indie
  <span class="legend-dot nonIndie-dot rank-1"></span> Non-indie
  <span class="legend-dot overlap-dot rank-1"></span> Overlap
  {#if showTrendLines}
    <span class="legend-line indie-trend-line"></span> Indie trend
    <span class="legend-line nonIndie-trend-line"></span> Non-indie trend
  {/if}
  <span class="rank-key">Outlined = overlapping · Large = 1st · medium = 2nd · small = 3rd</span>
  </div>

  <div class="selection" aria-live="polite">
    {#if hoveredYear !== null && hoveredSummary}
      <strong>{hoveredYear}</strong>
      <div class="selection-categories">
      {#each categories as category}
        <div class={`selection-category ${category}-text`}>
          <b>{categoryLabel(category)}</b>
          {#each ranks as rank}
            {@const band = bandFor(hoveredSummary, category, rank)}
            {#if band}
              <div class="selection-game">
                {#if band.game.header_image}
                  <img class="game-image" src={band.game.header_image} alt={`${band.game.name} header image`} />
                {/if}
                <span class="game-title">{rank + 1}. {band.game.name}</span>
                <span class="game-meta">{formatPrice(band.price)} · {formatReviews(totalReviews(band.game))} reviews · {formatSentiment(sentiment(band.game))} positive</span>
              </div>
            {:else}
              <div>{rank + 1}. No qualifying price band</div>
            {/if}
          {/each}
        </div>
      {/each}
      </div>
    {/if}
  </div>
  </div>
  </div>
</section>

<style>
  .price-trend { min-width: 0; }
  h2 { margin-bottom: 0.2rem; }
  .subtitle { color: #64748b; font-size: 0.82rem; margin: 0; }
  svg { display: block; height: auto; max-width: 100%; overflow: visible; }
  .chart-layout { display: block; margin-top: 0.75rem; }
  .chart-panel { min-width: 0; }
  .axis, .year-tick { stroke: #475569; stroke-width: 1; }
  .grid-line { stroke: #cbd5e1; stroke-dasharray: 2 3; }
  .tick-label, .axis-label { fill: #64748b; font-size: 10px; }
  .axis-label { font-size: 11px; }
  .dot { cursor: pointer; stroke: #fff; stroke-width: 1.5; transition: opacity 120ms ease, r 120ms ease, stroke-width 120ms ease; }
  .indie-dot { fill: #f97316; }
  .nonIndie-dot { fill: #64748b; }
  .overlap-dot { fill: #8b5cf6; }
  .overlap-focus { fill: #f59e0b; }
  .trend-line { fill: none; stroke: #dc2626; stroke-width: 2.5; pointer-events: none; }
  .nonIndie-trend-line { stroke-dasharray: 7 4; }
  /* .overlap-dot {
  stroke: #0f172a;
  stroke-width: 2.5;
  } */
  .dimmed-dot { opacity: 0.18; }
  .selected-dot { opacity: 1; stroke: #0f172a; stroke-width: 2.5; }
  .exploration-dot { fill: #16a34a; stroke: #fff; stroke-width: 2.5; }
  .legend { color: #64748b; font-size: 0.78rem; text-align: center; }
  .legend-dot { border-radius: 50%; display: inline-block; height: 0.65rem; margin: 0 0.3rem 0 0.8rem; vertical-align: middle; width: 0.65rem; }
  .legend-dot:first-child { margin-left: 0; }
  .legend-dot.indie-dot { background: #f97316; }
  .legend-dot.nonIndie-dot { background: #64748b; }
  .legend-dot.overlap-dot { background: #8b5cf6;}
  .legend-line { display: inline-block; width: 1.5rem; margin: 0 0.3rem 0 0.8rem; border-top: 2.5px solid #dc2626; vertical-align: middle; }
  .legend-line.nonIndie-trend-line { border-top-style: dashed; }
  .rank-key { margin-left: 0.8rem; }
  .selection { align-items: stretch; background: #f8fafc; border-left: 3px solid #94a3b8; border-radius: 0.35rem; box-sizing: border-box; color: #475569; display: block; height: 12rem; line-height: 1.3; overflow: visible; padding: 0.65rem; width: 100%; }
  .selection strong { color: #0f172a; }
  .selection-categories { display: grid; gap: 0.35rem 0.65rem; grid-template-columns: max-content repeat(3, minmax(0, 1fr)); margin-top: 0.45rem; min-width: 0; overflow-wrap: anywhere; width: 100%; }
  .selection-category { display: contents; }
  .selection-category b { align-self: center; display: block; grid-column: 1; margin-bottom: 0.05rem; }
  .selection-game { align-items: flex-start; display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; overflow-wrap: anywhere; }
  .game-image { border-radius: 0.25rem; box-shadow: 0 1px 3px #0f172a33; display: block; height: 2.25rem; object-fit: cover; width: 4rem; }
  .game-title { display: block; font-size: 0.74rem; font-weight: 700; line-height: 1.15; }
  .game-meta { color: #64748b; display: block; font-size: 0.68rem; line-height: 1.15; white-space: nowrap; }
  .indie-text b { color: #ea580c; }
  .nonIndie-text b { color: #475569; }
  .focused-selection { color: #0f172a; font-weight: 700; }
  @media (max-width: 600px) { .selection-categories { grid-template-columns: max-content repeat(3, minmax(0, 1fr)); } .selection { height: auto; min-height: 18rem; } }
</style>
