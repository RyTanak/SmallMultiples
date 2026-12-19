<script lang="ts">
  import { interpolateBlues, interpolateRdBu, rgb } from 'd3';
  import { untrack } from 'svelte';
  import type { SteamGame } from '../../types';
  import { centerTutorialTarget, ownershipMetricLabel, type HeatmapTutorialStep } from './chartTutorials';
  import { featuredGameIds, isFeaturedGame } from './featuredGames';

  type Props = {
    games: SteamGame[];
    width?: number;
    height?: number;
    tutorialStep?: HeatmapTutorialStep;
    tutorialInset?: number;
    navigationReady?: boolean;
    analysisMode?: boolean;
    analysisStepIndex?: number;
    onTutorialAction?: (action: NonNullable<HeatmapTutorialStep['action']>) => void;
    explorationGame?: SteamGame | null;
  };
  let { games, width = 620, height = 320, tutorialStep, tutorialInset = 0, navigationReady = true, analysisMode = false, analysisStepIndex = 0, onTutorialAction, explorationGame = null }: Props = $props();
  type Metric = 'reviews' | 'sales';
  let metric = $state<Metric>('reviews');
  let requestedMetric = $state<Metric>('reviews');
  let cellsReady = $state(false);
  let cellsSettled = $state(false);
  const cellRiseDuration = 240;
  let merged = $state(false);
  let selectedCell = $state<{ rowIndex: number; columnIndex: number } | null>(null);
  let featuredGameId = $state<number | null>(null);
  let chartScroll = $state<HTMLDivElement>();
  let chartControls = $state<HTMLDivElement>();
  let cellDetails = $state<HTMLElement>();
  let featuredDetails = $state<HTMLElement>();
  let mergeControl = $state<HTMLButtonElement>();
  const tutorialTarget = $derived(tutorialStep && {
    controls: chartControls,
    heatmaps: chartScroll,
    cell: cellDetails ?? chartScroll,
    featured: featuredDetails ?? chartScroll,
    merge: mergeControl ?? chartScroll
  }[tutorialStep.focus]);
  $effect(() => {
    if (navigationReady && tutorialTarget) return centerTutorialTarget(tutorialTarget, tutorialInset);
  });
  $effect(() => {
    if (!navigationReady) {
      cellsSettled = false;
      return;
    }
    cellsReady = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cellsSettled = true;
      return;
    }
    const lastCellDelay = (genres.length - 1) * 24 + (priceRanges.length - 1) * 18;
    const timer = window.setTimeout(() => (cellsSettled = true), lastCellDelay + 440 + 300);
    return () => window.clearTimeout(timer);
  });
  $effect(() => {
    const nextMetric = requestedMetric;
    if (metric === nextMetric) return;
    if (!cellsReady || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      metric = nextMetric;
      return;
    }
    const timer = window.setTimeout(() => (metric = nextMetric), cellRiseDuration);
    return () => window.clearTimeout(timer);
  });
  $effect(() => {
    if (tutorialStep?.action === 'merge' || tutorialStep?.metric) merged = false;
    if (tutorialStep?.action === 'merge' && chartScroll) scrollToMergeControl(chartScroll);
    if (tutorialStep?.showDifference) untrack(() => {
      if (!merged) setMerged(true);
    });
    if (tutorialStep?.metric) {
      requestedMetric = tutorialStep.metric;
      selectedCell = null;
    }
  });
  function selectCell(rowIndex: number, columnIndex: number, differencePanel: boolean) {
    if (merged !== differencePanel) return;
    selectedCell = { rowIndex, columnIndex };
    onTutorialAction?.('cell');
  }
  function selectCellWithKeyboard(event: KeyboardEvent, rowIndex: number, columnIndex: number, differencePanel: boolean) {
    // Let Space advance the tutorial once the cell-selection prompt is complete.
    const activateWithSpace = event.key === ' ' && (!tutorialStep || tutorialStep.action === 'cell');
    if (event.repeat || (event.key !== 'Enter' && !activateWithSpace)) return;
    event.preventDefault();
    selectCell(rowIndex, columnIndex, differencePanel);
  }
  function selectFeaturedGame(appId: number | null) {
    featuredGameId = appId;
    selectedCell = null;
    if (appId !== null) onTutorialAction?.('featured');
  }
  function scrollToMergeControl(container: HTMLDivElement) {
    if (!mergeControl || container.scrollWidth <= container.clientWidth) return;
    const button = mergeControl.getBoundingClientRect();
    const viewport = container.getBoundingClientRect();
    container.scrollTo({
      left: container.scrollLeft + button.left - viewport.left + (button.width - container.clientWidth) / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }
  function setMerged(value: boolean) {
    merged = value;
    selectedCell = null;
    if (value && chartScroll) scrollToMergeControl(chartScroll);
  }
  const id = $props.id();
  const priceRanges = ['Free', 'Below $20', '$20 and above'];
  const priceBucket = (game: SteamGame) => game.is_free || game.price_no_sales === 0 ? 0 : game.price_no_sales < 20 ? 1 : 2;
  const isIndie = (game: SteamGame) => game.genres.some((genre) => genre.toLowerCase() === 'indie');
  const owners = (game: SteamGame): number | null => {
    const bounds = game.estimated_owners.replaceAll(',', '').split('..').map((part) => Number(part.trim()));
    return bounds.length === 2 && bounds.every((value) => Number.isFinite(value) && value >= 0)
      ? (bounds[0] + bounds[1]) / 2 : null;
  };
  const totalReviews = (game: SteamGame) => game.positive_reviews + game.negative_reviews;
  const positiveReviewShare = (game: SteamGame) => totalReviews(game) > 0 ? game.positive_reviews / totalReviews(game) : null;
  const gameMetricValue = (game: SteamGame): number | null => metric === 'reviews'
    ? positiveReviewShare(game)
    : owners(game);
  const genres = [
    'Action',
    'Adventure',
    'Casual',
    'Education',
    'Racing',
    'RPG',
    'Simulation',
    'Massively Multiplayer',
    'Sports',
    'Strategy'
  ];
  const panels = $derived.by(() => [true, false].map((indie) => {
    const selectedGames = games.filter((game) => isIndie(game) === indie);
    return { label: indie ? 'Indie games' : 'Non-indie games', rows: genres.map((genre) => {
    const genreGames = selectedGames.filter((game) => game.genres.includes(genre));
    const totalOwners = genreGames.reduce((sum, game) => sum + (owners(game) ?? 0), 0);
    return { genre, cells: priceRanges.map((label, index) => {
      const matching = genreGames.filter((game) => priceBucket(game) === index);
      const positive = matching.reduce((sum, game) => sum + game.positive_reviews, 0);
      const reviews = matching.reduce((sum, game) => sum + game.positive_reviews + game.negative_reviews, 0);
      const estimatedOwners = matching.reduce((sum, game) => sum + (owners(game) ?? 0), 0);
      const hasOwners = matching.some((game) => owners(game) !== null);
      const value = metric === 'reviews'
        ? reviews > 0 ? positive / reviews : null
        : totalOwners > 0 && (matching.length === 0 || hasOwners) ? estimatedOwners / totalOwners : null;
      const topGame = matching
        .filter((game) => gameMetricValue(game) !== null)
        .reduce<SteamGame | null>((best, game) => {
          if (!best) return game;
          return (gameMetricValue(game) ?? -Infinity) > (gameMetricValue(best) ?? -Infinity) ? game : best;
        }, null);
      return { label, count: matching.length, value, reviews, estimatedOwners, topGame };
    }) };
    }) };
  }));
  const featuredGames = $derived.by(() => {
    const byId = new Map(games.filter(isFeaturedGame).map((game) => [game.app_id, game]));
    return featuredGameIds.flatMap((appId) => {
      const game = byId.get(appId);
      return game ? [game] : [];
    });
  });
  const featuredGame = $derived(featuredGames.find((game) => game.app_id === featuredGameId));
  const featuredInfo = $derived.by(() => {
    if (!featuredGame) return null;
    const panelIndex = isIndie(featuredGame) ? 0 : 1;
    const priceIndex = priceBucket(featuredGame);
    const locations = panels[panelIndex].rows
      .filter((row) => featuredGame.genres.includes(row.genre))
      .map((row) => ({ genre: row.genre, value: row.cells[priceIndex].value }));
    return { panelIndex, priceIndex, locations, reviewShare: positiveReviewShare(featuredGame) };
  });
  const isFeaturedGenre = (genre: string, panelIndex?: number) =>
    featuredInfo !== null && (panelIndex === undefined || featuredInfo.panelIndex === panelIndex) &&
    featuredInfo.locations.some((location) => location.genre === genre);
  const explorationInfo = $derived.by(() => {
    if (!explorationGame) return null;
    const panelIndex = isIndie(explorationGame) ? 0 : 1;
    const priceIndex = priceBucket(explorationGame);
    const genresInChart = panels[panelIndex].rows
      .filter((row) => explorationGame.genres.includes(row.genre))
      .map((row) => row.genre);
    return { panelIndex, priceIndex, genres: genresInChart };
  });
  const isExplorationCell = (genre: string, panelIndex: number, columnIndex: number) =>
    explorationInfo !== null && explorationInfo.panelIndex === panelIndex &&
    explorationInfo.priceIndex === columnIndex && explorationInfo.genres.includes(genre);
  $effect(() => {
    if (featuredGame && !merged && chartScroll) {
      chartScroll.scrollLeft = isIndie(featuredGame) ? 0 : chartScroll.scrollWidth - chartScroll.clientWidth;
    }
  });
  const colorDomain = $derived.by(() => {
    const values = panels.flatMap((panel) => panel.rows.flatMap((row) =>
      row.cells.flatMap((cell) => cell.value === null ? [] : [cell.value])
    ));
    return metric === 'reviews' && values.length > 0
      ? [Math.min(...values), Math.max(...values)]
      : [0, 1];
  });
  const colorPosition = (value: number) => colorDomain[1] === colorDomain[0]
    ? 0
    : Math.max(0, Math.min(1, (value - colorDomain[0]) / (colorDomain[1] - colorDomain[0])));
  function cellLabelColor(fill: string) {
    const { r, g, b } = rgb(fill);
    const linearize = (channel: number) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
    const whiteContrast = 1.05 / (luminance + 0.05);
    const blackContrast = (luminance + 0.05) / 0.05;
    return whiteContrast > blackContrast ? '#fff' : '#000';
  }
  const left = 155;
  const top = 40;
  const chartWidth = $derived(Math.max(width, 480));
  const rowHeight = 24;
  const chartHeight = $derived(Math.max(height, top + genres.length * rowHeight + 8));
  const cellWidth = $derived((chartWidth - left - 12) / 3);
  const cellCenterInset = $derived((left - 15) / chartWidth);
  const cellFallDelay = (rowIndex: number, columnIndex: number) => `${rowIndex * 24 + columnIndex * 18}ms`;
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
  const differences = $derived(panels[0].rows.map((row, rowIndex) => ({
    genre: row.genre,
    cells: row.cells.map((cell, columnIndex) => {
      const nonIndie = panels[1].rows[rowIndex].cells[columnIndex].value;
      const indie = cell.value;
      return { label: cell.label, indie, nonIndie, delta: indie === null || nonIndie === null ? null : indie - nonIndie };
    })
  })));
  const differenceLimit = $derived(Math.max(
    0.01,
    ...differences.flatMap((row) => row.cells.map((cell) => Math.abs(cell.delta ?? 0)))
  ));
  const differenceColor = (delta: number) => interpolateRdBu(0.5 + delta / (2 * differenceLimit));
  const percentagePoints = (delta: number) => {
    const rounded = Number((delta * 100).toFixed(1));
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} pp`;
  };
  const selectedCellInfo = $derived.by(() => {
    if (!selectedCell) return null;
    const selection = selectedCell;
    return panels.map((panel) => {
      const row = panel.rows[selection.rowIndex];
      const clicked = row.cells[selection.columnIndex];
      const highest = row.cells
        .filter((cell) => cell.value !== null)
        .reduce<(typeof row.cells)[number] | null>((best, cell) =>
          best === null || (cell.value ?? -Infinity) > (best.value ?? -Infinity) ? cell : best, null);
      return { label: panel.label, row, clicked, highest };
    });
  });
</script>

{#snippet featuredOutline(x: number, y: number)}
  <rect class="featured-outline featured-halo" x={x + 3.5} y={y + 3.5} width={cellWidth - 10} height={rowHeight - 10} rx="3" />
  <rect class="featured-outline" x={x + 3.5} y={y + 3.5} width={cellWidth - 10} height={rowHeight - 10} rx="3" />
{/snippet}
{#snippet explorationOutline(x: number, y: number)}
  <rect class="exploration-outline exploration-halo" x={x + 1} y={y + 1} width={cellWidth - 5} height={rowHeight - 5} rx="3" />
  <rect class="exploration-outline" x={x + 1} y={y + 1} width={cellWidth - 5} height={rowHeight - 5} rx="3" />
{/snippet}

<section class="genre-price" style:--cell-center-inset={`${cellCenterInset}`}>
  <div class="control-row" bind:this={chartControls} style={`width: ${chartWidth}px`}>
    <fieldset class="metric-control">
      <!-- <legend>Color represents</legend> -->
      <label><input type="radio" name="gp-heatmap-metric" value="reviews" bind:group={requestedMetric} />Positive review %</label>
      <label><input type="radio" name="gp-heatmap-metric" value="sales" bind:group={requestedMetric} />{ownershipMetricLabel}</label>
    </fieldset>
    {#if featuredGames.length}
      <label class="featured-picker">
        Featured game
        <select class:tutorial-control={tutorialStep?.action === 'featured'} bind:value={() => featuredGameId, selectFeaturedGame}>
          <option value={null}>Choose a game</option>
          {#each [true, false] as indie}
            {@const group = featuredGames.filter((game) => isIndie(game) === indie)}
            {#if group.length}
              <optgroup label={indie ? 'Indie' : 'Non-indie'}>
                {#each group as game (game.app_id)}
                  <option value={game.app_id}>{game.name}</option>
                {/each}
              </optgroup>
            {/if}
          {/each}
        </select>
      </label>
    {/if}
  </div>
  <!-- <p class="description">
    {#if metric === 'reviews'}Positive reviews &divide; all reviews in each cell, weighted by review count.
    {:else}Share of estimated owners across price ranges within each genre. Owner-range midpoints are a proxy for sales, including free-game ownership.{/if}
  </p> -->
  <br class="heatmap-spacer"/>
  {#if merged}
    <div class="legend" aria-label="Percentage-point difference, indie minus non-indie">
      <span>Indie minus non-indie</span>
      <span>{percentagePoints(-differenceLimit)}</span>
      <span class="gradient" style:background={`linear-gradient(to right, ${differenceColor(-differenceLimit)}, ${differenceColor(0)}, ${differenceColor(differenceLimit)})`}></span>
      <span>{percentagePoints(differenceLimit)}</span><span class="missing"></span><span>No data</span>
    </div>
  {:else}
  <div class="legend" aria-label={`Color scale from ${percent(colorDomain[0])} to ${percent(colorDomain[1])}`}>
    <span>{percent(colorDomain[0])}</span><span class="gradient"></span><span>{percent(colorDomain[1])}</span><span class="missing"></span><span>No data</span>
  </div>
  {/if}
  {#if games.length === 0}
    <p>No game data available.</p>
  {:else}
    <h3 class="heatmap-mode-heading" aria-live="polite">
      {metric === 'reviews' ? 'Positive review %' : ownershipMetricLabel}
    </h3>
    <div class="chart-scroll" bind:this={chartScroll}>
      <div class="heatmaps" class:merged class:cells-ready={cellsReady} class:metric-changing={metric !== requestedMetric} style:--cell-rise-duration={`${cellRiseDuration}ms`} id={`${id}-heatmaps`}>
      {#each panels as panel, panelIndex}
      <div class="heatmap-panel" class:non-indie={panelIndex === 1} aria-hidden={merged}>
      <h3>{panel.label}</h3>
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`${panel.label} genre price heatmap: ${metric === 'reviews' ? 'positive review percentage' : 'percent of estimated owners'}`}>
        <title>Genres by price range</title>
        {#each priceRanges as label, index}
          <text x={left + (index + 0.5) * cellWidth} y={28} text-anchor="middle" class="column-label">{label}</text>
        {/each}
        {#key metric}
        {#each panel.rows as row, rowIndex}
          {@const featuredGenre = isFeaturedGenre(row.genre, panelIndex)}
          <text x={left - 10} y={top + rowIndex * rowHeight + rowHeight / 2} dominant-baseline="middle" text-anchor="end" class="row-label" class:featured-genre={featuredGenre}>{row.genre}</text>
          {#each row.cells as cell, columnIndex}
            {@const highlighted = featuredGenre && featuredInfo?.priceIndex === columnIndex}
            {@const explored = isExplorationCell(row.genre, panelIndex, columnIndex)}
            {@const fill = cell.value === null ? '#e5e7eb' : interpolateBlues(colorPosition(cell.value))}
            <g class="heatmap-cell" style:--cell-fall-delay={cellFallDelay(rowIndex, columnIndex)}>
              <title>{row.genre} · {cell.label}: {cell.value === null ? 'No data' : percent(cell.value)}; {cell.count} games; {metric === 'reviews' ? `${cell.reviews.toLocaleString()} reviews` : `${cell.estimatedOwners.toLocaleString()} estimated owners`}{highlighted ? `; includes ${featuredGame?.name}` : ''}{explored ? `; includes ${explorationGame?.name}` : ''}</title>
              <rect class:selected={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex} x={left + columnIndex * cellWidth} y={top + rowIndex * rowHeight} width={cellWidth - 3} height={rowHeight - 3} rx="3" {fill} role="button" tabindex={merged ? -1 : 0} aria-label={`${row.genre}, ${cell.label}: ${cell.value === null ? 'No data' : percent(cell.value)}${highlighted ? `; includes ${featuredGame?.name}` : ''}${explored ? `; includes ${explorationGame?.name}` : ''}`} aria-pressed={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex} onclick={() => selectCell(rowIndex, columnIndex, false)} onkeydown={(event) => selectCellWithKeyboard(event, rowIndex, columnIndex, false)} />
              <text class="heatmap-cell-value" x={left + (columnIndex + 0.5) * cellWidth - 1.5} y={top + rowIndex * rowHeight + (rowHeight - 3) / 2} dominant-baseline="middle" text-anchor="middle" fill={cellLabelColor(fill)}>{cell.value === null ? '—' : percent(cell.value)}</text>
              {#if highlighted}
                {@render featuredOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
              {/if}
              {#if explored}
                {@render explorationOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
              {/if}
            </g>
          {/each}
        {/each}
        {/key}
        {#if analysisMode && cellsSettled && metric === requestedMetric && tutorialStep?.focus === 'heatmaps'}
          {#each (analysisStepIndex === 0 ? [1] : analysisStepIndex === 1 ? [0, 1] : panelIndex === 1 ? [0, 1, 2] : []) as columnIndex}
            <rect class="analysis-evidence-band" x={left + columnIndex * cellWidth + 1} y={top + 1} width={cellWidth - 5} height={genres.length * rowHeight - 5} rx="3" />
          {/each}
        {/if}
      </svg>
      </div>
      {/each}
      <div class="difference-panel" aria-hidden={!merged}>
        <h3>Indie minus non-indie</h3>
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Genre price heatmap of differences in ${metric === 'reviews' ? 'positive review percentage' : 'percent of estimated owners'}`}>
          {#each priceRanges as label, index}
            <text x={left + (index + 0.5) * cellWidth} y={28} text-anchor="middle" class="column-label">{label}</text>
          {/each}
          {#key metric}
          {#each differences as row, rowIndex}
            {@const featuredGenre = isFeaturedGenre(row.genre)}
            {@const exploredGenre = explorationInfo?.genres.includes(row.genre)}
            <text x={left - 10} y={top + rowIndex * rowHeight + rowHeight / 2} dominant-baseline="middle" text-anchor="end" class="row-label" class:featured-genre={featuredGenre}>{row.genre}</text>
            {#each row.cells as cell, columnIndex}
              {@const highlighted = featuredGenre && featuredInfo?.priceIndex === columnIndex}
              {@const explored = exploredGenre && explorationInfo?.priceIndex === columnIndex}
              {@const fill = cell.delta === null ? '#e5e7eb' : differenceColor(cell.delta)}
              <g class="heatmap-cell" style:--cell-fall-delay={cellFallDelay(rowIndex, columnIndex)}>
                <title>{`${row.genre}, ${cell.label}. Indie: ${cell.indie === null ? 'No data' : percent(cell.indie)}. Non-indie: ${cell.nonIndie === null ? 'No data' : percent(cell.nonIndie)}. Difference: ${cell.delta === null ? 'No data' : percentagePoints(cell.delta)}.`}{highlighted ? ` Includes ${featuredGame?.name}.` : ''}</title>
                <rect class:selected={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex}
                  x={left + columnIndex * cellWidth} y={top + rowIndex * rowHeight} width={cellWidth - 3} height={rowHeight - 3} rx="3"
                  {fill}
                  role="button" tabindex={merged ? 0 : -1}
                  aria-label={`${row.genre}, ${cell.label}: indie minus non-indie ${cell.delta === null ? 'No data' : percentagePoints(cell.delta)}${highlighted ? `; includes ${featuredGame?.name}` : ''}`}
                  aria-pressed={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex}
                  onclick={() => selectCell(rowIndex, columnIndex, true)}
                  onkeydown={(event) => selectCellWithKeyboard(event, rowIndex, columnIndex, true)} />
                <text class="heatmap-cell-value" x={left + (columnIndex + 0.5) * cellWidth - 1.5} y={top + rowIndex * rowHeight + (rowHeight - 3) / 2} dominant-baseline="middle" text-anchor="middle" fill={cellLabelColor(fill)}>{cell.delta === null ? '?' : percentagePoints(cell.delta)}</text>
                {#if highlighted}
                  {@render featuredOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
                {/if}
                {#if explored}
                  {@render explorationOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
                {/if}
              </g>
            {/each}
          {/each}
          {/key}
        </svg>
      </div>
      <div class="merge-control">
        <button
          type="button"
          bind:this={mergeControl}
          class:tutorial-control={tutorialStep?.action === 'merge'}
          aria-controls={`${id}-heatmaps`}
          onclick={() => {
            setMerged(!merged);
            if (merged) onTutorialAction?.('merge');
          }}
          onkeydown={(event) => {
            if (tutorialStep?.action === 'merge' && event.key === ' ') event.stopPropagation();
          }}
        >{merged ? 'Split' : 'Merge'}</button>
      </div>
      </div>
    </div>
  {/if}
  {#if featuredGame && featuredInfo}
    <section class="cell-details featured-details" bind:this={featuredDetails} aria-labelledby={`${id}-featured-title`} aria-live="polite">
      <h3 id={`${id}-featured-title`}>{featuredGame.name}</h3>
      <dl class="featured-stats">
        <div><dt>Classification</dt><dd>{featuredInfo.panelIndex === 0 ? 'Indie' : 'Non-indie'}</dd></div>
        <div><dt>Price category</dt><dd>{priceRanges[featuredInfo.priceIndex]}</dd></div>
        <div><dt>Heatmap genres</dt><dd>{featuredInfo.locations.map((location) => location.genre).join(', ') || 'None shown'}</dd></div>
        <div><dt>Positive reviews</dt><dd>{featuredInfo.reviewShare === null ? 'No data' : percent(featuredInfo.reviewShare)}</dd></div>
        <div><dt>Total reviews</dt><dd>{totalReviews(featuredGame).toLocaleString()}</dd></div>
        <div><dt>Average playtime</dt><dd>{(featuredGame.avg_playtime_forever / 60).toFixed(1)} hours</dd></div>
      </dl>
      {#if featuredInfo.locations.length}
        <h4>Highlighted heatmap cells</h4>
        <ul class="featured-locations">
          {#each featuredInfo.locations as location (location.genre)}
            <li>
              <strong>{location.genre}</strong>
              <span>{priceRanges[featuredInfo.priceIndex]}</span>
              <span class="location-metric">
                {metric === 'reviews' ? 'Cell positive reviews' : ownershipMetricLabel}
                <strong>{location.value === null ? 'No data' : percent(location.value)}</strong>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
  {#if selectedCellInfo}
    <aside class="cell-details" bind:this={cellDetails} aria-live="polite">
      <div class="cell-details-heading">
        <div>
          <h3>{selectedCellInfo[0].row.genre} price details</h3>
          <p>Clicked cell: {selectedCellInfo[0].clicked.label}</p>
        </div>
        <button type="button" onclick={() => selectedCell = null}>Clear selection</button>
      </div>
      <div class="cell-details-grid">
        {#each selectedCellInfo as info}
          <div class="cell-detail">
            <strong>{info.label}</strong>
            {#if info.highest?.topGame}
              <span>Top game: {info.highest.topGame.name}</span>
            {:else}
              <span>Top game: No data</span>
            {/if}
          </div>
        {/each}
      </div>
    </aside>
  {/if}
  <!-- <p class="description">Indie status follows the Indie genre. Games can appear in multiple genre rows. Prices use the undiscounted USD price; $20 belongs to the highest range.</p> -->
</section>

<style>
  .genre-price { min-width: 0; container-type: inline-size; --featured-accent: #7e22ce; --featured-tint: #faf5ff; }
  .control-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; width: 100%; max-width: 100%; }
  .featured-picker { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 0.875rem; }
  .featured-picker select { min-width: 11rem; max-width: 100%; padding: 5px 8px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #172033; font: inherit; }
  .metric-control { display: flex; flex-direction: row; align-items: center; gap: 16px; margin: 0; padding: 0; border: 0; }
  .metric-control label { display: flex; align-items: center; gap: 10px; font-size: 14px; cursor: pointer; }
  .metric-control input { appearance: none; width: 20px; height: 20px; margin: 0; border: 1px solid #ddd; border-radius: 50%; background: white; flex-shrink: 0; cursor: pointer; }
  .metric-control input:checked { border: 7px solid #202124; }
  .metric-control input:focus-visible { outline: 2px solid #202124; outline-offset: 3px; }
  .heatmap-spacer { display: none; }
  .legend { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.45rem; font-size: 0.75rem; }
  .gradient { width: 120px; height: 12px; background: linear-gradient(to right, #f7fbff, #6baed6, #08306b); }
  .missing { width: 12px; height: 12px; margin-left: 0.5rem; background: #e5e7eb; }
  .chart-scroll { overflow-x: auto; }
  .analysis-evidence-band { fill: none; stroke: #dc2626; stroke-width: 4; pointer-events: none; }
  .heatmaps {
    --panel-gap: 12px;
    /* The cells sit to the right of each SVG's center because of the genre labels. */
    --cell-group-offset: calc((100% - var(--panel-gap)) * var(--cell-center-inset) / 4);
    position: relative;
    display: grid;
    grid-template-columns: repeat(2, minmax(360px, 1fr));
    gap: var(--panel-gap);
    min-width: 732px;
  }
  @container (min-width: 732px) {
    .chart-scroll { overflow: visible; }
    .heatmaps { inset-inline-start: calc(-1 * var(--cell-group-offset)); }
  }
  .heatmap-panel { transition: transform 504ms ease, opacity 120ms ease; }
  .merged .heatmap-panel { transform: translateX(calc(50% + 6px)); opacity: 0; transition-delay: 0ms, 384ms; pointer-events: none; }
  .merged .heatmap-panel.non-indie { transform: translateX(calc(-50% - 6px)); }
  .difference-panel { position: absolute; top: 0; left: 50%; width: calc(50% - 6px); transform: translateX(-50%); opacity: 0; visibility: hidden; }
  .merged .difference-panel { opacity: 1; visibility: visible; transition: opacity 120ms ease 384ms; }
  .heatmap-panel h3, .difference-panel h3 { padding-inline-start: calc(100% * var(--cell-center-inset)); }
  .merge-control { grid-column: 1 / -1; display: flex; justify-content: center; margin-top: 8px; padding-inline-start: calc(2 * var(--cell-group-offset)); }
  .merge-control button { padding: 6px 12px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #243247; font: inherit; cursor: pointer; }
  .tutorial-control { outline: 2px solid #1e3a8a; outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) {
    .heatmap-panel, .merged .difference-panel { transition: none; }
  }
  h3 { margin: 8px 0 0; text-align: center; font-size: 1rem; }
  .heatmap-mode-heading { margin: 1px 0 2px; font-size: 1.2rem; }
  svg { display: block; width: 100%; height: auto; font-family: inherit; font-size: 12px; }
  .column-label { font-weight: 600; fill: #243247; }
  .row-label { fill: #243247; }
  .featured-genre { fill: var(--featured-accent); font-weight: 700; }
  .heatmap-cell-value, .featured-outline, .exploration-outline { pointer-events: none; }
  @media (prefers-reduced-motion: no-preference) {
    .heatmaps:not(.cells-ready) .heatmap-cell { opacity: 0; }
    .cells-ready .heatmap-cell {
      animation: heatmap-cell-in 440ms cubic-bezier(0.22, 0.8, 0.35, 1) var(--cell-fall-delay) both;
    }
    .metric-changing .heatmap-cell {
      animation: heatmap-cell-up var(--cell-rise-duration) ease-in both;
    }
  }
  @keyframes heatmap-cell-up {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(-52px); }
  }
  @keyframes heatmap-cell-in {
    from { opacity: 0; transform: translateY(-60px); }
    75% { opacity: 1; transform: translateY(3px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .featured-outline { fill: none; stroke: var(--featured-accent); stroke-width: 2.5; }
  .featured-outline.featured-halo { stroke: white; stroke-width: 5; }
  .exploration-outline { fill: none; stroke: #16a34a; stroke-width: 2.5; }
  .exploration-outline.exploration-halo { stroke: white; stroke-width: 5; }
  .heatmap-panel rect[role="button"] { cursor: pointer; }
  .heatmap-panel rect[role="button"]:focus-visible { outline: 2px solid #172033; outline-offset: 2px; }
  .heatmap-panel rect[role="button"].selected { stroke: #172033; stroke-width: 2; }
  .difference-panel rect[role="button"] { cursor: pointer; }
  .difference-panel rect[role="button"]:focus-visible { outline: 2px solid #172033; outline-offset: 2px; }
  .difference-panel rect[role="button"].selected { stroke: #172033; stroke-width: 2; }
  .difference-panel text { pointer-events: none; }
  .cell-details { margin-top: 16px; padding: 12px; border: 1px solid #94a3b8; border-radius: 6px; background: #fff; }
  .cell-details-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .cell-details h3 { margin: 0; text-align: left; }
  .cell-details p { margin: 4px 0 0; color: #475569; font-size: 0.85rem; }
  .cell-details button { padding: 5px 10px; border: 1px solid #94a3b8; border-radius: 4px; background: white; cursor: pointer; }
  .cell-details-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
  .cell-detail { display: grid; gap: 4px; padding: 10px; background: #f8fafc; color: #243247; font-size: 0.85rem; }
  .featured-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 10px 16px; margin: 12px 0; }
  .featured-stats dt, .featured-locations span { color: #475569; font-size: 0.8rem; }
  .featured-stats dd { margin: 3px 0 0; font-size: 0.875rem; font-weight: 600; }
  .featured-details h4 { margin: 16px 0 8px; }
  .featured-locations { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 8px; padding: 0; margin: 0; list-style: none; }
  .featured-locations li { display: grid; gap: 4px; padding: 8px 10px; border: 1px solid var(--featured-accent); border-radius: 6px; background: var(--featured-tint); }
  .location-metric { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  @media (max-width: 560px) {
    .control-row { flex-wrap: wrap; }
  }
</style>



