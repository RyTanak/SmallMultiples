<script lang="ts">
  import { interpolateBlues, interpolateRdBu } from 'd3';
  import type { SteamGame } from '../../types';
  import { featuredGameIds, isFeaturedGame } from './featuredGames';

  type Props = { games: SteamGame[]; width?: number; height?: number; messageIndex?: number; explorationGame?: SteamGame | null };
  let { games, width = 620, height = 420, messageIndex, explorationGame = null }: Props = $props();
  let metric = $state<'reviews' | 'sales'>('reviews');
  $effect(() => {
    if (messageIndex !== undefined) metric = messageIndex === 0 ? 'reviews' : 'sales';
  });
  let merged = $state(false);
  let selectedCell = $state<{ rowIndex: number; columnIndex: number } | null>(null);
  let featuredGameId = $state<number | null>(null);
  let chartScroll = $state<HTMLDivElement>();
  function toggleMerge() {
    merged = !merged;
    selectedCell = null;
    if (merged && chartScroll) {
      chartScroll.scrollTo({
        left: (chartScroll.scrollWidth - chartScroll.clientWidth) / 2,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    }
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
  const left = 155;
  const top = 48;
  const chartWidth = $derived(Math.max(width, 480));
  const rowHeight = 32;
  const chartHeight = $derived(Math.max(height, top + genres.length * rowHeight + 12));
  const cellWidth = $derived((chartWidth - left - 12) / 3);
  const cellCenterInset = $derived((left - 15) / chartWidth);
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

{#snippet featuredOutline(x: number, y: number, indie: boolean)}
  <rect class="featured-outline featured-halo" x={x + 2} y={y + 2} width={cellWidth - 7} height={rowHeight - 7} rx="3" />
  <rect class="featured-outline" class:non-indie={!indie} x={x + 2} y={y + 2} width={cellWidth - 7} height={rowHeight - 7} rx="3" />
{/snippet}
{#snippet explorationOutline(x: number, y: number)}
  <rect class="exploration-outline exploration-halo" x={x + 1} y={y + 1} width={cellWidth - 5} height={rowHeight - 5} rx="3" />
  <rect class="exploration-outline" x={x + 1} y={y + 1} width={cellWidth - 5} height={rowHeight - 5} rx="3" />
{/snippet}

<section class="genre-price">
  <header class="chart-header" style={`width: ${chartWidth}px`}>
    <div>
      <h2>Genre &times; price</h2>
    </div>
  </header>
  <div class="control-row" style={`width: ${chartWidth}px`}>
    <fieldset class="metric-control">
      <!-- <legend>Color represents</legend> -->
      <label><input type="radio" name="gp-heatmap-metric" value="reviews" bind:group={metric} />Positive review %</label>
      <label><input type="radio" name="gp-heatmap-metric" value="sales" bind:group={metric} />Ownership share</label>
    </fieldset>
    {#if featuredGames.length}
      <label class="featured-picker">
        Featured game
        <select bind:value={featuredGameId} onchange={() => selectedCell = null}>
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
  <br/>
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
    <div class="chart-scroll" bind:this={chartScroll}>
      <div class="heatmaps" class:merged id={`${id}-heatmaps`}>
      {#each panels as panel, panelIndex}
      <div class="heatmap-panel" class:non-indie={panelIndex === 1} aria-hidden={merged}>
      <h3>{panel.label}</h3>
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`${panel.label} genre price heatmap: ${metric === 'reviews' ? 'positive review percentage' : 'estimated ownership share'}`}>
        <title>Genres by price range</title>
        {#each priceRanges as label, index}
          <text x={left + (index + 0.5) * cellWidth} y={28} text-anchor="middle" class="column-label">{label}</text>
        {/each}
        {#each panel.rows as row, rowIndex}
          {@const featuredGenre = isFeaturedGenre(row.genre, panelIndex)}
          {@const exploredGenre = explorationInfo?.panelIndex === panelIndex && explorationInfo.genres.includes(row.genre)}
          <text x={left - 10} y={top + rowIndex * rowHeight + rowHeight / 2} dominant-baseline="middle" text-anchor="end" class="row-label" class:featured-genre={featuredGenre} class:non-indie={panelIndex === 1}>{row.genre}</text>
          {#each row.cells as cell, columnIndex}
            {@const highlighted = featuredGenre && featuredInfo?.priceIndex === columnIndex}
            {@const explored = exploredGenre && explorationInfo?.priceIndex === columnIndex}
            <g>
              <title>{row.genre} · {cell.label}: {cell.value === null ? 'No data' : percent(cell.value)}; {cell.count} games; {metric === 'reviews' ? `${cell.reviews.toLocaleString()} reviews` : `${cell.estimatedOwners.toLocaleString()} estimated owners`}{highlighted ? `; includes ${featuredGame?.name}` : ''}{explored ? `; includes ${explorationGame?.name}` : ''}</title>
              <rect class:selected={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex} x={left + columnIndex * cellWidth} y={top + rowIndex * rowHeight} width={cellWidth - 3} height={rowHeight - 3} rx="3" fill={cell.value === null ? '#e5e7eb' : interpolateBlues(colorPosition(cell.value))} role="button" tabindex={merged ? -1 : 0} aria-label={`${row.genre}, ${cell.label}: ${cell.value === null ? 'No data' : percent(cell.value)}${highlighted ? `; includes ${featuredGame?.name}` : ''}${explored ? `; includes ${explorationGame?.name}` : ''}`} aria-pressed={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex} onclick={() => { if (!merged) selectedCell = { rowIndex, columnIndex }; }} onkeydown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && !merged) { event.preventDefault(); selectedCell = { rowIndex, columnIndex }; } }} />
              <text class="cell-value" x={left + (columnIndex + 0.5) * cellWidth - 1.5} y={top + rowIndex * rowHeight + (rowHeight - 3) / 2} dominant-baseline="middle" text-anchor="middle" fill={cell.value !== null && colorPosition(cell.value) > 0.6 ? 'white' : '#172033'}>{cell.value === null ? '—' : percent(cell.value)}</text>
              {#if highlighted}
                {@render featuredOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight, panelIndex === 0)}
              {/if}
              {#if explored}
                {@render explorationOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
              {/if}
            </g>
          {/each}
        {/each}
      </svg>
      </div>
      {/each}
      <div class="difference-panel" aria-hidden={!merged}>
        <h3 style:padding-inline-start={`${cellCenterInset * 100}%`}>Indie minus non-indie</h3>
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Genre price heatmap of differences in ${metric === 'reviews' ? 'positive review percentage' : 'ownership share'}`}>
          {#each priceRanges as label, index}
            <text x={left + (index + 0.5) * cellWidth} y={28} text-anchor="middle" class="column-label">{label}</text>
          {/each}
          {#each differences as row, rowIndex}
            {@const featuredGenre = isFeaturedGenre(row.genre)}
            {@const exploredGenre = explorationInfo?.genres.includes(row.genre)}
            <text x={left - 10} y={top + rowIndex * rowHeight + rowHeight / 2} dominant-baseline="middle" text-anchor="end" class="row-label" class:featured-genre={featuredGenre} class:non-indie={featuredInfo?.panelIndex === 1}>{row.genre}</text>
            {#each row.cells as cell, columnIndex}
              {@const highlighted = featuredGenre && featuredInfo?.priceIndex === columnIndex}
              {@const explored = exploredGenre && explorationInfo?.priceIndex === columnIndex}
              <g>
                <title>{`${row.genre}, ${cell.label}. Indie: ${cell.indie === null ? 'No data' : percent(cell.indie)}. Non-indie: ${cell.nonIndie === null ? 'No data' : percent(cell.nonIndie)}. Difference: ${cell.delta === null ? 'No data' : percentagePoints(cell.delta)}.`}{highlighted ? ` Includes ${featuredGame?.name}.` : ''}</title>
                <rect class:selected={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex}
                  x={left + columnIndex * cellWidth} y={top + rowIndex * rowHeight} width={cellWidth - 3} height={rowHeight - 3} rx="3"
                  fill={cell.delta === null ? '#e5e7eb' : differenceColor(cell.delta)}
                  role="button" tabindex={merged ? 0 : -1}
                  aria-label={`${row.genre}, ${cell.label}: indie minus non-indie ${cell.delta === null ? 'No data' : percentagePoints(cell.delta)}${highlighted ? `; includes ${featuredGame?.name}` : ''}`}
                  aria-pressed={selectedCell?.rowIndex === rowIndex && selectedCell?.columnIndex === columnIndex}
                  onclick={() => { if (merged) selectedCell = { rowIndex, columnIndex }; }}
                  onkeydown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && merged) { event.preventDefault(); selectedCell = { rowIndex, columnIndex }; } }} />
                <text x={left + (columnIndex + 0.5) * cellWidth - 1.5} y={top + rowIndex * rowHeight + (rowHeight - 3) / 2} dominant-baseline="middle" text-anchor="middle" fill={cell.delta !== null && Math.abs(cell.delta) / differenceLimit > 0.65 ? 'white' : '#172033'}>{cell.delta === null ? '?' : percentagePoints(cell.delta)}</text>
                {#if highlighted}
                  {@render featuredOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight, featuredInfo?.panelIndex === 0)}
                {/if}
                {#if explored}
                  {@render explorationOutline(left + columnIndex * cellWidth, top + rowIndex * rowHeight)}
                {/if}
              </g>
            {/each}
          {/each}
        </svg>
      </div>
      <div class="merge-control" style:padding-inline-start={`calc(${cellCenterInset * 50}% - ${cellCenterInset * 6}px)`}>
        <button type="button" aria-controls={`${id}-heatmaps`} onclick={toggleMerge}>{merged ? 'Split' : 'Merge'}</button>
      </div>
      </div>
    </div>
  {/if}
  {#if featuredGame && featuredInfo}
    <section class="cell-details featured-details" class:non-indie={featuredInfo.panelIndex === 1} aria-labelledby={`${id}-featured-title`} aria-live="polite">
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
                {metric === 'reviews' ? 'Cell positive reviews' : 'Cell ownership share'}
                <strong>{location.value === null ? 'No data' : percent(location.value)}</strong>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
  {#if selectedCellInfo}
    <aside class="cell-details" aria-live="polite">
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
  .genre-price { min-width: 0; }
  .chart-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; width: 100%; max-width: 100%; }
  h2 { margin: 0 0 1rem; }
  .control-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; width: 100%; max-width: 100%; }
  .featured-picker { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 0.875rem; }
  .featured-picker select { min-width: 11rem; max-width: 100%; padding: 5px 8px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #172033; font: inherit; }
  .metric-control { display: flex; flex-direction: row; align-items: center; gap: 16px; margin: 0; padding: 0; border: 0; }
  .metric-control label { display: flex; align-items: center; gap: 10px; font-size: 14px; cursor: pointer; }
  .metric-control input { appearance: none; width: 20px; height: 20px; margin: 0; border: 1px solid #ddd; border-radius: 50%; background: white; flex-shrink: 0; cursor: pointer; }
  .metric-control input:checked { border: 7px solid #202124; }
  .metric-control input:focus-visible { outline: 2px solid #202124; outline-offset: 3px; }
  .legend { display: flex; align-items: center; gap: 0.5rem; font-size: 0.75rem; }
  .gradient { width: 120px; height: 12px; background: linear-gradient(to right, #f7fbff, #6baed6, #08306b); }
  .missing { width: 12px; height: 12px; margin-left: 0.5rem; background: #e5e7eb; }
  .chart-scroll { overflow-x: auto; }
  .heatmaps { position: relative; display: grid; grid-template-columns: repeat(2, minmax(360px, 1fr)); gap: 12px; min-width: 732px; }
  .heatmap-panel { transition: transform 504ms ease, opacity 120ms ease; }
  .merged .heatmap-panel { transform: translateX(calc(50% + 6px)); opacity: 0; transition-delay: 0ms, 384ms; pointer-events: none; }
  .merged .heatmap-panel.non-indie { transform: translateX(calc(-50% - 6px)); }
  .difference-panel { position: absolute; top: 0; left: 50%; width: calc(50% - 6px); transform: translateX(-50%); opacity: 0; visibility: hidden; }
  .merged .difference-panel { opacity: 1; visibility: visible; transition: opacity 120ms ease 384ms; }
  .merge-control { grid-column: 1 / -1; display: flex; justify-content: center; margin-top: 8px; }
  .merge-control button { padding: 6px 12px; border: 1px solid #94a3b8; border-radius: 5px; background: white; color: #243247; font: inherit; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) {
    .heatmap-panel, .merged .difference-panel { transition: none; }
  }
  h3 { margin: 16px 0 0; text-align: center; font-size: 1rem; }
  svg { display: block; width: 100%; height: auto; font-family: inherit; font-size: 12px; }
  .column-label { font-weight: 600; fill: #243247; }
  .row-label { fill: #243247; }
  .featured-genre { fill: #9a3412; font-weight: 700; }
  .featured-genre.non-indie { fill: #075985; }
  .cell-value, .featured-outline { pointer-events: none; }
  .featured-outline { fill: none; stroke: #ea580c; stroke-width: 2; }
  .featured-outline.non-indie { stroke: #0284c7; }
  .featured-outline.featured-halo { stroke: white; stroke-width: 4; }
  .exploration-outline { fill: none; stroke: #16a34a; stroke-width: 2.5; }
  .exploration-outline.exploration-halo { stroke: white; stroke-width: 5; }
  .heatmap-panel rect[role="button"] { cursor: pointer; }
  .heatmap-panel rect[role="button"]:focus-visible { outline: 2px solid #172033; outline-offset: 2px; }
  .heatmap-panel rect[role="button"].selected { stroke: #172033; stroke-width: 2; }
  .difference-panel rect[role="button"] { cursor: pointer; }
  .difference-panel rect[role="button"]:focus-visible { outline: 2px solid #172033; outline-offset: 2px; }
  .difference-panel rect[role="button"].selected { stroke: #172033; stroke-width: 2; }
  .difference-panel text { pointer-events: none; }
  .cell-details { margin-top: 16px; padding: 12px; border: 1px solid #94a3b8; border-radius: 6px; }
  .cell-details-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .cell-details h3 { margin: 0; text-align: left; }
  .cell-details p { margin: 4px 0 0; color: #475569; font-size: 0.85rem; }
  .cell-details button { padding: 5px 10px; border: 1px solid #94a3b8; border-radius: 4px; background: white; cursor: pointer; }
  .cell-details-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
  .cell-detail { display: grid; gap: 4px; padding: 10px; background: #f8fafc; color: #243247; font-size: 0.85rem; }
  .featured-details { --game-accent: #ea580c; --game-tint: #fff7ed; }
  .featured-details.non-indie { --game-accent: #0284c7; --game-tint: #f0f9ff; }
  .featured-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 10px 16px; margin: 12px 0; }
  .featured-stats dt, .featured-locations span { color: #475569; font-size: 0.8rem; }
  .featured-stats dd { margin: 3px 0 0; font-size: 0.875rem; font-weight: 600; }
  .featured-details h4 { margin: 16px 0 8px; }
  .featured-locations { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 8px; padding: 0; margin: 0; list-style: none; }
  .featured-locations li { display: grid; gap: 4px; padding: 8px 10px; border: 1px solid var(--game-accent); border-radius: 6px; background: var(--game-tint); }
  .location-metric { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  @media (max-width: 560px) {
    .chart-header, .control-row { flex-wrap: wrap; }
  }
</style>



