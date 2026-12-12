<script lang='ts'>
  import type { SteamGame } from '../../types';

  type TutorialFilter = 'all' | 'indie' | 'aaa' | 'value';
  type Props = {
    games: SteamGame[];
    explorationGame?: SteamGame | null;
    interactionEnabled?: boolean;
    tutorialFilter?: TutorialFilter;
    clearSelectionToken?: number;
    onSelectionChange?: (count: number) => void;
  };
  type Group = 'AAA' | 'Indie';
  type MetricKey = 'playtimeSkew' | 'criticDisconnect' | 'value' | 'dlc' | 'discount';
  type Metric = { key: MetricKey; label: string; shortLabel: string };
  type MetricValues = Record<MetricKey, number | null>;
  type Glyph = { key: string; company: string; group: Group | null; game: SteamGame; metrics: MetricValues; slot: number; slotCount: number };
  type Scale = { low: number; high: number; usable: boolean };

  let {
    games,
    explorationGame = null,
    interactionEnabled = true,
    tutorialFilter = 'all',
    clearSelectionToken = 0,
    onSelectionChange = () => {},
  }: Props = $props();
  const AAA_COMPANIES = ['CAPCOM', 'FromSoftware', 'Ubisoft Montreal', 'DICE', 'Bethesda Game Studios', 'Larian Studios', 'Valve'];
  const INDIE_COMPANIES = ['Facepunch Studios', 'Klei Entertainment', 'Unknown Worlds Entertainment', 'Extremely OK Games', 'Hopoo Games', 'Supergiant Games', 'Scott Cawthon'];
  const GROUPS: { name: Group; companies: string[] }[] = [{ name: 'AAA', companies: AAA_COMPANIES }, { name: 'Indie', companies: INDIE_COMPANIES }];
  const ALL_COMPANIES = GROUPS.flatMap((group) => group.companies);
  const COMPANY_GROUP = new Map<string, Group>([
    ...AAA_COMPANIES.map((company) => [company, 'AAA' as Group] as const),
    ...INDIE_COMPANIES.map((company) => [company, 'Indie' as Group] as const),
  ]);
  const METRICS: Metric[] = [
    { key: 'playtimeSkew', label: 'Playtime Skew', shortLabel: 'Skew' },
    { key: 'criticDisconnect', label: 'User-critic Disconnect', shortLabel: 'Disconnect' },
    { key: 'value', label: 'Hours-per-Dollar Value', shortLabel: 'Value' },
    { key: 'dlc', label: 'DLC Count', shortLabel: 'DLC' },
    { key: 'discount', label: 'Discount', shortLabel: 'Discount' },
  ];
  const finite = (value: number | null | undefined) => value !== null && value !== undefined && Number.isFinite(value) ? value : null;
  const totalReviews = (game: SteamGame) => game.positive_reviews + game.negative_reviews;
  const formatNumber = (value: number | null, digits = 1) => value === null || !Number.isFinite(value) ? 'N/A' : value.toLocaleString(undefined, { maximumFractionDigits: digits });
  const formatPercent = (value: number | null) => value === null || !Number.isFinite(value) ? 'N/A' : `${formatNumber(value)}%`;
  const formatPrice = (game: SteamGame) => game.is_free || game.price_usd <= 0 ? '$0.00 (free)' : `$${game.price_usd.toFixed(2)}`;
  const basePriceFor = (game: SteamGame) => game.discount_pct < 100 ? finite(game.price_usd / (1 - game.discount_pct / 100)) : null;
  const hoursPerDollar = (game: SteamGame) => { const base = basePriceFor(game); return game.median_playtime > 0 && game.price_usd > 0 && base !== null ? finite(game.median_playtime / 60 / base) : null; };
  const formatHoursPerDollar = (game: SteamGame) => { const value = hoursPerDollar(game); return value === null ? 'N/A' : `${formatNumber(value, 2)} hours/dollar`; };
  const formatDate = (game: SteamGame) => game.release_date?.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) ?? 'Unknown date';
  const normalizedCompany = (value: string) => {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'capcom co., ltd.' || normalized === 'capcom co., ltd' || normalized === 'capcom') return 'CAPCOM';
    if (normalized.startsWith('ubisoft montreal')) return 'Ubisoft Montreal';
    if (normalized.startsWith('square enix')) return 'Square Enix';
    if (normalized.includes('fromsoftware')) return 'FromSoftware';
    if (normalized.startsWith('maddy makes games') || normalized.startsWith('extremely ok games')) return 'Extremely OK Games';
    return ALL_COMPANIES.find((company) => company.toLowerCase() === normalized) ?? null;
  };
  const companyForGame = (game: SteamGame) => normalizedCompany(game.developer) ?? (game.developer.trim() || 'Unknown developer');
  const groupForGame = (game: SteamGame): Group | null => {
    const company = normalizedCompany(game.developer);
    return company ? COMPANY_GROUP.get(company) ?? null : null;
  };
  const gameMetrics = (game: SteamGame): MetricValues => {
    const reviews = totalReviews(game); const base = basePriceFor(game);
    return {
      playtimeSkew: game.median_playtime > 0 ? finite((game.avg_playtime_forever / game.median_playtime) * 100) : null,
      criticDisconnect: game.metacritic_score !== null && reviews > 0 ? finite(100 - (game.metacritic_score - (game.positive_reviews / reviews) * 100)) : null,
      value: game.median_playtime > 0 && game.price_usd > 0 && base !== null ? finite((game.median_playtime / base) * 100) : null,
      dlc: finite(game.dlc_count), discount: finite(game.discount_pct),
    };
  };
  const eligibleMetrics = (game: SteamGame) => {
    const metrics = gameMetrics(game);
    return game.release_date !== null && metrics.playtimeSkew !== null && metrics.value !== null && metrics.dlc !== null && metrics.discount !== null;
  };

  const subset = $derived(games.filter((game) => eligibleMetrics(game) && normalizedCompany(game.developer) !== null).map((game) => ({ game, company: normalizedCompany(game.developer)! })));
  const summaries = $derived.by(() => {
    const candidates = new Map<string, SteamGame[]>();
    subset.forEach(({ game, company }) => candidates.set(company, [...(candidates.get(company) ?? []), game]));
    return ALL_COMPANIES.flatMap((company) => {
      const selectedGames = (candidates.get(company) ?? [])
        .sort((first, second) => totalReviews(second) - totalReviews(first) || (second.release_date?.getTime() ?? 0) - (first.release_date?.getTime() ?? 0) || first.name.localeCompare(second.name))
        .slice(0, 6);
      return selectedGames.map((game, slot): Glyph => ({ key: `${company}|${game.app_id}`, company, group: COMPANY_GROUP.get(company)!, game, metrics: gameMetrics(game), slot, slotCount: selectedGames.length }));
    });
  });
  const explorationGlyph = $derived.by(() => {
    if (!explorationGame || !eligibleMetrics(explorationGame)) return null;
    const company = normalizedCompany(explorationGame.developer) ?? ALL_COMPANIES[0];
    return {
      key: `exploration|${explorationGame.app_id}`,
      company,
      group: COMPANY_GROUP.get(company) ?? null,
      game: explorationGame,
      metrics: gameMetrics(explorationGame),
      slot: 0,
      slotCount: 1
    } satisfies Glyph;
  });
  const visibleSummaries = $derived(explorationGlyph ? [explorationGlyph] : summaries);
  const summaryByKey = $derived(new Map(summaries.map((summary) => [summary.key, summary])));
  const percentile = (values: number[], probability: number) => {
    if (!values.length) return null;
    const sorted = [...values].sort((first, second) => first - second);
    const index = (sorted.length - 1) * probability;
    const lower = Math.floor(index); const upper = Math.ceil(index);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
  };
  const scales = $derived.by(() => Object.fromEntries(METRICS.map(({ key }) => {
    const values = summaries.map((summary) => summary.metrics[key]).filter((value): value is number => value !== null);
    const low = percentile(values, 0.05); const high = percentile(values, 0.95);
    return [key, { low: low ?? 0, high: high ?? 0, usable: low !== null && high !== null && high > low }];
  })) as Record<MetricKey, Scale>);

  const width = 1540; const height = 650;
  const margin = { top: 50, right: 24, bottom: 102, left: 74 };
  const plotWidth = width - margin.left - margin.right; const plotHeight = height - margin.top - margin.bottom;
  const columnWidth = plotWidth / ALL_COMPANIES.length; const rowHeight = plotHeight / 6;
  const maxRadius = Math.min(rowHeight * 0.34, columnWidth * 0.3); const minRadius = 6;
  const minimumRadiusFor = (radius: number) => minRadius * radius / maxRadius;
  let selectedKeys = $state<string[]>([]); let replacementSlot = $state(0);
  let hoveredKey = $state<string | null>(null); let showFormulas = $state(false);
  let searchSelection = $state<Glyph | null>(null);
  const selected = $derived(searchSelection ? [searchSelection] : selectedKeys.map((key) => summaryByKey.get(key)).filter((value): value is Glyph => value !== undefined));
  const hasMatches = $derived(explorationGame ? explorationGlyph !== null : subset.length > 0);
  const tutorialValueGames = new Set(['Don\'t Starve', 'Risk of Rain 2', 'Subnautica', 'Resident Evil 4', 'Sekiro', 'Counter-Strike: Source']);
  const isTutorialHighlighted = (glyph: Glyph) => {
    if (tutorialFilter === 'all') return true;
    if (tutorialFilter === 'indie') return ['Facepunch Studios', 'Klei Entertainment', 'Hopoo Games', 'Scott Cawthon'].includes(glyph.company);
    if (tutorialFilter === 'aaa') return ['CAPCOM', 'Ubisoft Montreal'].includes(glyph.company);
    return tutorialValueGames.has(glyph.game.name);
  };
  const radiusFor = (glyph: Glyph, key: MetricKey, radius = maxRadius, minimumRadius = minimumRadiusFor(radius)) => {
    const value = glyph.metrics[key]; const scale = scales[key];
    if (value === null || !scale.usable) return null;
    const normalized = Math.max(0, Math.min(1, (value - scale.low) / (scale.high - scale.low)));
    return minimumRadius + normalized * (radius - minimumRadius);
  };
  const starVerticesFromRadii = (outerRadii: (number | null)[], radius: number, minimumRadius = minimumRadiusFor(radius)) => {
    const validRadii = outerRadii.filter((value): value is number => value !== null);
    if (validRadii.length < 3) return [];
    const innerRadius = Math.min(radius * 0.42, Math.min(...validRadii) * 0.7);
    return outerRadii.flatMap((outerRadius, index) => {
      const outer = outerRadius ?? minimumRadius;
      const outerAngle = (-90 + index * 72) * Math.PI / 180;
      const innerAngle = (-90 + index * 72 + 36) * Math.PI / 180;
      return [
        { x: Math.cos(outerAngle) * outer, y: Math.sin(outerAngle) * outer },
        { x: Math.cos(innerAngle) * innerRadius, y: Math.sin(innerAngle) * innerRadius },
      ];
    });
  };
  const pointInsidePolygon = (x: number, y: number, vertices: { x: number; y: number }[]) => {
    let inside = false;
    for (let vertexIndex = 0, previousIndex = vertices.length - 1; vertexIndex < vertices.length; previousIndex = vertexIndex++) {
      const vertex = vertices[vertexIndex]; const previousVertex = vertices[previousIndex];
      const crossesRay = (vertex.y > y) !== (previousVertex.y > y) && x < ((previousVertex.x - vertex.x) * (y - vertex.y)) / (previousVertex.y - vertex.y) + vertex.x;
      if (crossesRay) inside = !inside;
    }
    return inside;
  };
  const starPixelsFromRadii = (outerRadii: (number | null)[], radius: number, minimumRadius = minimumRadiusFor(radius)) => {
    const vertices = starVerticesFromRadii(outerRadii, radius, minimumRadius);
    if (!vertices.length) return [];
    const pixelSize = Math.max(2.5, radius / 9);
    const minimumX = Math.floor((Math.min(...vertices.map((vertex) => vertex.x)) - pixelSize) / pixelSize) * pixelSize;
    const maximumX = Math.ceil((Math.max(...vertices.map((vertex) => vertex.x)) + pixelSize) / pixelSize) * pixelSize;
    const minimumY = Math.floor((Math.min(...vertices.map((vertex) => vertex.y)) - pixelSize) / pixelSize) * pixelSize;
    const maximumY = Math.ceil((Math.max(...vertices.map((vertex) => vertex.y)) + pixelSize) / pixelSize) * pixelSize;
    const pixels: { x: number; y: number; size: number }[] = [];
    for (let pixelX = minimumX; pixelX <= maximumX; pixelX += pixelSize) {
      for (let pixelY = minimumY; pixelY <= maximumY; pixelY += pixelSize) {
        if (pointInsidePolygon(pixelX + pixelSize / 2, pixelY + pixelSize / 2, vertices)) pixels.push({ x: pixelX, y: pixelY, size: pixelSize });
      }
    }
    return pixels;
  };
  const starPixelsFor = (glyph: Glyph, radius = maxRadius) => {
    const minimumRadius = minimumRadiusFor(radius);
    return starPixelsFromRadii(METRICS.map((metric) => radiusFor(glyph, metric.key, radius, minimumRadius)), radius, minimumRadius);
  };
  const starBorderPixelsFor = (pixels: { x: number; y: number; size: number }[]) => {
    if (!pixels.length) return [];
    const pixelSize = pixels[0].size;
    const occupied = new Set(pixels.map((pixel) => `${pixel.x}|${pixel.y}`));
    const borderKeys = new Set<string>();
    const borderPixels: { x: number; y: number; size: number }[] = [];
    const neighborOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const pixel of pixels) {
      for (const [horizontalOffset, verticalOffset] of neighborOffsets) {
        const borderX = pixel.x + horizontalOffset * pixelSize;
        const borderY = pixel.y + verticalOffset * pixelSize;
        const borderKey = `${borderX}|${borderY}`;
        if (!occupied.has(borderKey) && !borderKeys.has(borderKey)) {
          borderKeys.add(borderKey);
          borderPixels.push({ x: borderX, y: borderY, size: pixelSize });
        }
      }
    }
    return borderPixels;
  };
  const referenceStarPixels = starPixelsFromRadii([48, 48, 48, 48, 48], 48);
  const referenceBorderPixels = starBorderPixelsFor(referenceStarPixels);
  const starEyesFor = (radius = maxRadius) => {
    const faceRadius = radius;
    const eyeWidth = Math.max(2, faceRadius * 0.12);
    const eyeHeight = Math.max(3, faceRadius * 0.22);
    const eyeBorder = Math.max(0.45, faceRadius * 0.0125);
    const eyeY = -faceRadius * 0.1;
    const eyeOffset = faceRadius * 0.22;
    return [
      { x: -eyeOffset - eyeWidth / 2, y: eyeY, width: eyeWidth, height: eyeHeight, border: eyeBorder, angle: 0 },
      { x: eyeOffset - eyeWidth / 2, y: eyeY, width: eyeWidth, height: eyeHeight, border: eyeBorder, angle: 0 },
    ];
  };
  const isSelected = (key: string) => selectedKeys.includes(key);
  const activate = (glyph: Glyph) => {
    if (!interactionEnabled || !isTutorialHighlighted(glyph)) return;
    searchSelection = null;
    const existingIndex = selectedKeys.indexOf(glyph.key);
    if (existingIndex >= 0) {
      selectedKeys = selectedKeys.filter((key) => key !== glyph.key);
      onSelectionChange(selectedKeys.length);
      return;
    }
    if (selectedKeys.length < 2) {
      selectedKeys = [...selectedKeys, glyph.key];
      onSelectionChange(selectedKeys.length);
      return;
    }
    const nextKeys = [...selectedKeys]; nextKeys[replacementSlot] = glyph.key;
    selectedKeys = nextKeys; replacementSlot = replacementSlot === 0 ? 1 : 0;
    onSelectionChange(selectedKeys.length);
  };
  const onKeydown = (event: KeyboardEvent, glyph: Glyph) => {
    if (event.key === 'Enter' && interactionEnabled && isTutorialHighlighted(glyph)) { event.preventDefault(); activate(glyph); }
  };
  const clearSelection = () => { selectedKeys = []; replacementSlot = 0; searchSelection = null; onSelectionChange(0); };
  $effect(() => {
    if (clearSelectionToken > 0) {
      selectedKeys = [];
      replacementSlot = 0;
      searchSelection = null;
    }
  });
  const toggleFormulaReference = () => { showFormulas = !showFormulas; };
  const companyX = (index: number) => margin.left + index * columnWidth + columnWidth / 2;
  const slotY = (slot: number, slotCount = 6) => margin.top + (6 - slotCount + slot) * rowHeight + rowHeight / 2;
  const metricDisplay = (value: number | null, key: MetricKey) => key === 'discount' || key === 'criticDisconnect' || key === 'playtimeSkew' ? formatPercent(value) : formatNumber(value, 1);
  const normalizeTitle = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const editDistance = (first: string, second: string) => {
    const previous = Array.from({ length: second.length + 1 }, (_, index) => index);
    for (let row = 1; row <= first.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= second.length; column += 1) current[column] = Math.min(current[column - 1] + 1, previous[column] + 1, previous[column - 1] + (first[row - 1] === second[column - 1] ? 0 : 1));
      for (let column = 0; column <= second.length; column += 1) previous[column] = current[column];
    }
    return previous[second.length];
  };
  const searchScore = (name: string, query: string) => {
    const title = normalizeTitle(name);
    if (title === query) return 10000;
    if (title.startsWith(query)) return 5000 - title.length;
    if (title.includes(query)) return 2500 - title.length;
    return 1000 - (editDistance(query, title) / Math.max(query.length, title.length, 1)) * 1000;
  };
  let searchQuery = $state('');
  const searchMatches = $derived.by(() => {
    const query = normalizeTitle(searchQuery);
    if (!query) return [];
    return games.filter((game) => normalizeTitle(game.name).includes(query) || searchScore(game.name, query) > 0).sort((first, second) => searchScore(second.name, query) - searchScore(first.name, query) || totalReviews(second) - totalReviews(first)).slice(0, 8);
  });
  const selectSearchGlyph = (game: SteamGame) => {
    searchSelection = { key: `search|${game.app_id}`, company: companyForGame(game), group: groupForGame(game), game, metrics: gameMetrics(game), slot: 0, slotCount: 1 };
    selectedKeys = [];
    replacementSlot = 0;
    searchQuery = game.name;
  };
</script>

<section class=glyphs aria-labelledby=glyph-title>
  {#if games.length === 0}<p class=empty-state>Loading Steam game data...</p>{:else if !hasMatches}<p class=empty-state>No eligible games from the selected companies were found in the dataset.</p>{:else}
    <div class='visual-row'>
      {#if explorationGame}
        {@const glyph = explorationGlyph}
        {#if glyph}
          {@const pixels = starPixelsFor(glyph, 80)}{@const borderPixels = starBorderPixelsFor(pixels)}
          <div class='exploration-glyph-panel'>
            <h3>{glyph.game.name}</h3>
            <svg viewBox='-110 -110 220 220' role='img' aria-label={`Glyph metrics for ${glyph.game.name}`}>
              {#if pixels.length >= 3}
                {#each borderPixels as pixel}<rect class='glyph-border-pixel exploration-glyph-border' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}
                {#each pixels as pixel}<rect class='glyph-pixel exploration-glyph-pixel' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}
                {#each starEyesFor(80) as eye}<rect class='star-eye-border' x={eye.x - eye.border} y={eye.y - eye.border} width={eye.width + eye.border * 2} height={eye.height + eye.border * 2} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} /><rect class='star-eye' x={eye.x} y={eye.y} width={eye.width} height={eye.height} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} />{/each}
              {/if}
              {#each METRICS as metric, metricIndex}{@const radius = radiusFor(glyph, metric.key, 80, minimumRadiusFor(80))}{#if radius !== null}{@const angle = (-90 + metricIndex * 72) * Math.PI / 180}<circle class='vertex exploration-glyph-vertex' cx={Math.cos(angle) * radius} cy={Math.sin(angle) * radius} r='2.5' />{/if}{/each}
            </svg>
            <p>{glyph.company} · {formatDate(glyph.game)}</p>
          </div>
        {/if}
      {:else}
      <div class='chart-panel'>
      <svg viewBox='0 0 1540 650' role='img' aria-label='Pentagon glyph chart comparing selected games per company'>
        <title>Selected games by AAA and indie company</title>
        <text class='axis-label' transform='translate(18 315) rotate(-90)' text-anchor='middle'>Games ordered by total reviews</text>
        {#each Array(6) as _, slot}<line class='row-guide' x1={margin.left} x2={width - margin.right} y1={slotY(slot) + rowHeight / 2} y2={slotY(slot) + rowHeight / 2} />{/each}
        {#each ALL_COMPANIES as company, index}
          {@const x = companyX(index)}
          <line class='column-guide' x1={x} x2={x} y1={margin.top} y2={margin.top + plotHeight} />
          <text class={`company-label ${COMPANY_GROUP.get(company)?.toLowerCase()}`} transform={`translate(${x - 3} ${height - 48}) rotate(-52)`} text-anchor='end'>{company}</text>
          {#if index === AAA_COMPANIES.length - 1}<line class='group-divider' x1={x + columnWidth / 2} x2={x + columnWidth / 2} y1={margin.top - 12} y2={margin.top + plotHeight + 12} />{/if}
        {/each}
        {#each visibleSummaries as glyph}
          {@const index = ALL_COMPANIES.indexOf(glyph.company)}{@const x = companyX(index)}{@const y = slotY(glyph.slot, glyph.slotCount)}{@const key = glyph.key}{@const pixels = starPixelsFor(glyph)}{@const borderPixels = starBorderPixelsFor(pixels)}
          <g class:active={isSelected(key) || hoveredKey === key} class:dimmed={selectedKeys.length > 0 && !isSelected(key)} class:tutorial-dimmed={!isTutorialHighlighted(glyph)}>
            <title>{glyph.game.name}, {glyph.company}, {formatDate(glyph.game)}</title>
            <g transform={`translate(${x} ${y})`}>
              {#if pixels.length >= 3}{#each borderPixels as pixel}<rect class='glyph-border-pixel' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}{#each pixels as pixel}<rect class={`glyph-pixel ${glyph.group?.toLowerCase() ?? 'unclassified'}`} x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}{#each starEyesFor() as eye}<rect class='star-eye-border' x={eye.x - eye.border} y={eye.y - eye.border} width={eye.width + eye.border * 2} height={eye.height + eye.border * 2} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} /><rect class='star-eye' x={eye.x} y={eye.y} width={eye.width} height={eye.height} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} />{/each}{/if}
            </g>
            {#each METRICS as metric, metricIndex}{@const radius = radiusFor(glyph, metric.key)}{#if radius !== null}{@const angle = (-90 + metricIndex * 72) * Math.PI / 180}<circle class='vertex' cx={x + Math.cos(angle) * radius} cy={y + Math.sin(angle) * radius} r='1.8' />{/if}{/each}
            <rect class='hit-target' class:disabled={!interactionEnabled || !isTutorialHighlighted(glyph)} x={x - columnWidth * 0.42} y={y - rowHeight / 2} width={columnWidth * 0.84} height={rowHeight} tabindex={interactionEnabled && isTutorialHighlighted(glyph) ? 0 : -1} role='button' aria-disabled={!interactionEnabled || !isTutorialHighlighted(glyph)} aria-pressed={isSelected(key)} aria-label={glyph.game.name + ', ' + glyph.company + ', game slot ' + (glyph.slot + 1)} onclick={() => activate(glyph)} onkeydown={(event) => onKeydown(event, glyph)} onmouseenter={() => hoveredKey = key} onmouseleave={() => hoveredKey = null} onfocus={() => hoveredKey = key} onblur={() => hoveredKey = null} />
          </g>
        {/each}
      </svg>
      </div>
      {/if}
      <div class='reference-panel'>
      <button class='reference-trigger' type='button' aria-expanded={showFormulas} aria-controls='glyph-formulas' onclick={toggleFormulaReference}>
        <span class='reference-heading'>Glyph metrics</span>
        <svg viewBox='0 0 280 215' role='img' aria-label='Reference glyph with metric labels'>
          <g transform='translate(105 82)'>{#each referenceBorderPixels as pixel}<rect class='reference-border-pixel' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}{#each referenceStarPixels as pixel}<rect class='reference-pixel' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}<rect class='reference-eye-border' x='-18.5' y='-15.5' width='9' height='18' /><rect class='reference-eye-border' x='9.5' y='-15.5' width='9' height='18' /><rect class='reference-eye' x='-18' y='-15' width='8' height='17' /><rect class='reference-eye' x='10' y='-15' width='8' height='17' /></g>
          <circle class='reference-point' cx='105' cy='35' r='3.5' /><circle class='reference-point' cx='153' cy='70' r='3.5' /><circle class='reference-point' cx='135' cy='126' r='3.5' /><circle class='reference-point' cx='75' cy='126' r='3.5' /><circle class='reference-point' cx='57' cy='70' r='3.5' />
          <text class='reference-label' x='105' y='19' text-anchor='middle'>Playtime Skew</text><text class='reference-label' x='164' y='68'>Disconnect</text><text class='reference-label' x='144' y='146'>Value</text><text class='reference-label' x='66' y='146' text-anchor='end'>DLC</text><text class='reference-label' x='45' y='68' text-anchor='end'>Discount</text>
        </svg>
        <span class='reference-hint'>Click to {showFormulas ? 'hide' : 'show'} formulas</span>
      </button>
      {#if showFormulas}<div id='glyph-formulas' class='formula-window' aria-live='polite'><p><strong>Playtime Skew:</strong> average / median playtime * 100.</p><p><strong>Disconnect:</strong> 100 - (metacritic - positive review share).</p><p><strong>Value:</strong> median playtime / base price.</p><p><strong>DLC:</strong> reported downloadable content count.</p><p><strong>Discount:</strong> current discount percentage.</p></div>{/if}
    </div></div>
    {#snippet gameDetail(glyph: Glyph, enlarged = false)}
      {@const game = glyph.game}
      <article class:enlarged-detail={enlarged} class='game-detail'>
        {#if enlarged}
          {@const pixels = starPixelsFor(glyph, 90)}{@const borderPixels = starBorderPixelsFor(pixels)}
          <svg class='detail-glyph' viewBox='-110 -110 220 220' role='img' aria-label='Enlarged metric glyph'>
            {#if pixels.length >= 3}{#each borderPixels as pixel}<rect class='glyph-border-pixel' x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}{#each pixels as pixel}<rect class={`glyph-pixel ${glyph.group?.toLowerCase() ?? 'unclassified'}`} x={pixel.x} y={pixel.y} width={pixel.size + 0.2} height={pixel.size + 0.2} />{/each}{#each starEyesFor(90) as eye}<rect class='star-eye-border' x={eye.x - eye.border} y={eye.y - eye.border} width={eye.width + eye.border * 2} height={eye.height + eye.border * 2} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} /><rect class='star-eye' x={eye.x} y={eye.y} width={eye.width} height={eye.height} transform={`rotate(${eye.angle} ${eye.x + eye.width / 2} ${eye.y + eye.height / 2})`} />{/each}{/if}
            {#each METRICS as metric, metricIndex}{@const radius = radiusFor(glyph, metric.key, 90, minimumRadiusFor(90))}{#if radius !== null}{@const angle = (-90 + metricIndex * 72) * Math.PI / 180}<circle class='vertex' cx={Math.cos(angle) * radius} cy={Math.sin(angle) * radius} r='3' />{/if}{/each}
          </svg>
        {/if}
        <h4>{game.name}</h4>
        <p class='detail-meta'>{glyph.company} ({glyph.group ?? 'Unclassified'}) · Released {formatDate(game)} · {formatNumber(totalReviews(game), 0)} total reviews</p>
        <span>Playtime Skew: {metricDisplay(glyph.metrics.playtimeSkew, 'playtimeSkew')} ({formatNumber(game.avg_playtime_forever / 60, 2)} hours average / {formatNumber(game.median_playtime / 60, 2)} hours median)</span>
        <span>User-critic Disconnect: {metricDisplay(glyph.metrics.criticDisconnect, 'criticDisconnect')} ({game.metacritic_score === null ? 'N/A' : formatNumber(game.metacritic_score, 0) + ' metacritic'} · {formatNumber(game.positive_reviews, 0)} positive / {formatNumber(game.negative_reviews, 0)} negative reviews)</span>
        <span>Hours-per-Dollar Value: {formatHoursPerDollar(game)} ({formatNumber(game.median_playtime / 60, 2)} hours median / {basePriceFor(game) === null ? 'N/A' : '$' + formatNumber(basePriceFor(game), 2) + ' base price'})</span>
        <span>DLC Count: {metricDisplay(glyph.metrics.dlc, 'dlc')}</span><span>Discounted Price: {formatPrice(game)} · Discount: {formatPercent(glyph.metrics.discount)}</span>
      </article>
    {/snippet}
    {#if selected.length === 1}
      <aside class='details' aria-labelledby='selected-heading'><div class='details-heading-row'><div><h3 id='selected-heading'>Selected game details</h3><p>All five plotted metrics and their raw inputs are shown below.</p></div><button class='clear-button' type='button' onclick={clearSelection}>Clear selection</button></div>{@render gameDetail(selected[0], true)}</aside>
    {:else if selected.length === 2}
      <aside class='details comparison' aria-labelledby='comparison-heading'><div class='details-heading-row'><div><h3 id='comparison-heading'>Glyph comparison</h3><p>Selected games are shown side by side using the same metric scales.</p></div><button class='clear-button' type='button' onclick={clearSelection}>Clear comparison</button></div><div class='comparison-grid'>{@render gameDetail(selected[0], true)}{@render gameDetail(selected[1], true)}</div></aside>
    {/if}
    <div class='exploration-panel' aria-labelledby='exploration-title'>
      <h3 id='exploration-title'>Explore a game</h3>
      <p>Search every game in the dataset by title. The closest matches update as you type.</p>
      <label class='search-label' for='game-search'>Game title</label>
      <input id='game-search' class='game-search' type='search' bind:value={searchQuery} placeholder='Search game titles...' autocomplete='off' />
      {#if searchQuery.trim()}
        <div class='search-results' aria-live='polite'>
          {#if searchMatches.length}
            {#each searchMatches as game}
              <button class='search-result' type='button' onclick={() => selectSearchGlyph(game)}><span>{game.name}</span><small>{companyForGame(game)} · {formatNumber(totalReviews(game), 0)} reviews</small></button>
            {/each}
          {:else}<p class='search-empty'>No matching games found.</p>{/if}
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .glyphs{min-width:0}.subtitle,.details p,.legend,.selection-status{color:#64748b;font-size:.82rem}svg{display:block;max-width:100%;height:auto;overflow:visible}.axis-label,.group-label{fill:#475569;font-size:11px;font-weight:600}.tick-label,.company-label{fill:#64748b;font-size:10px}.company-label{font-weight:600}.company-label.aaa,.aaa-group{fill:#075985}.company-label.indie,.indie-group{fill:#9a3412}.column-guide,.row-guide{stroke:#e2e8f0;stroke-width:1}.group-divider{stroke:#64748b;stroke-width:2}.glyph-border-pixel{fill:#0f172a;shape-rendering:crispEdges;pointer-events:none}.glyph-pixel{fill-opacity:.72;shape-rendering:crispEdges;transition:opacity 420ms ease,fill 420ms ease}.glyph-pixel.aaa{fill:#0284c7}.glyph-pixel.indie{fill:#ea580c}.star-eye-border{fill:#94a3b8;shape-rendering:crispEdges;pointer-events:none}.star-eye{fill:#0f172a;shape-rendering:crispEdges;pointer-events:none}.vertex{fill:#fff;stroke:#1e293b;stroke-width:1;pointer-events:none}.hit-target{fill:transparent;cursor:pointer;outline:none}.hit-target.disabled{cursor:default;pointer-events:none}g.active .glyph-pixel{fill-opacity:.95}g.active .hit-target:focus{stroke:#0f172a;stroke-width:2;stroke-dasharray:3 2}g.dimmed{opacity:.25}g.tutorial-dimmed{opacity:.18;filter:grayscale(1);transition:opacity 420ms ease,filter 420ms ease}
  .legend{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;margin-top:.45rem}.legend-item{display:inline-flex;align-items:center;gap:.3rem}.swatch{width:.75rem;height:.75rem;border:1px solid #1e293b;display:inline-block}.swatch.aaa{background:#0284c7}.swatch.indie{background:#ea580c}.visual-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(15rem,18rem);gap:1rem;align-items:start}.chart-panel{min-width:0;overflow:visible}.chart-panel svg{width:100%;max-width:100%;height:auto}.reference-panel{min-width:0;padding:.65rem;border:1px solid #e2e8f0;background:#fff}.reference-trigger{display:block;width:100%;padding:0;border:0;background:transparent;color:inherit;cursor:pointer;text-align:left}.reference-trigger:focus-visible{outline:2px solid #0f172a;outline-offset:3px}.reference-heading{display:block;margin-bottom:.3rem;color:#0f172a;font-size:.9rem;font-weight:700}.reference-trigger svg{display:block;width:100%;height:auto}.reference-border-pixel{fill:#0f172a;shape-rendering:crispEdges}.reference-pixel{fill:#dbeafe;shape-rendering:crispEdges}.reference-point{fill:#0284c7;stroke:#fff;stroke-width:2}.reference-eye-border{fill:#94a3b8;shape-rendering:crispEdges}.reference-eye{fill:#0f172a;shape-rendering:crispEdges}.reference-label{fill:#475569;font-size:10px}.reference-hint{display:block;margin-top:.25rem;color:#64748b;font-size:.75rem}.formula-window{margin-top:.55rem;padding:.5rem;border-top:1px solid #e2e8f0;color:#475569;font-size:.72rem}.formula-window p{margin:.25rem 0}.formula-window strong{color:#0f172a}
  .exploration-glyph-panel{min-width:0;padding:1rem;border:1px solid #e2e8f0;background:#fff;text-align:center}.exploration-glyph-panel h3{margin:0;color:#0f172a;font-size:1rem}.exploration-glyph-panel svg{display:block;width:min(100%,18rem);height:auto;margin:1rem auto}.exploration-glyph-panel p{margin:0;color:#64748b;font-size:.8rem}
  .exploration-glyph-border{fill:#166534}.exploration-glyph-pixel{fill:#22c55e;fill-opacity:1}.exploration-glyph-vertex{stroke:#166534;stroke-width:2}
  .selection-status{margin-top:.6rem}.exploration-panel{display:none;margin-top:.85rem;padding:.75rem;border:1px solid #e2e8f0;background:#f8fafc}.exploration-panel h3{margin:0;color:#0f172a}.exploration-panel p{margin:.2rem 0 .55rem;color:#64748b;font-size:.82rem}.search-label{display:block;margin-bottom:.25rem;color:#334155;font-size:.78rem;font-weight:600}.game-search{box-sizing:border-box;width:100%;padding:.5rem .6rem;border:1px solid #94a3b8;background:#fff;color:#0f172a;font:inherit}.game-search:focus-visible{outline:2px solid #0f172a;outline-offset:2px}.search-results{display:grid;gap:.35rem;margin-top:.5rem}.search-result{display:flex;justify-content:space-between;gap:1rem;width:100%;padding:.45rem .55rem;border:1px solid #cbd5e1;background:#fff;color:#0f172a;text-align:left;cursor:pointer}.search-result:hover,.search-result:focus-visible{border-color:#475569;background:#f1f5f9}.search-result small{color:#64748b}.search-empty{margin:0!important}.details{margin-top:.75rem;padding:.65rem .8rem;border-left:3px solid #94a3b8;background:#f8fafc;min-height:4rem}.details h3{margin:0;color:#0f172a}.details p{margin:.2rem 0 .55rem}.details-heading-row{display:flex;justify-content:space-between;gap:1rem;align-items:start}.clear-button{flex:none;padding:.35rem .55rem;border:1px solid #94a3b8;background:#fff;color:#334155;cursor:pointer}.clear-button:focus-visible{outline:2px solid #0f172a;outline-offset:2px}.comparison-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}.game-detail{display:grid;gap:.12rem;padding:.5rem;background:#fff;border:1px solid #e2e8f0;color:#475569;font-size:.78rem}.game-detail h4{margin:0 0 .15rem;color:#0f172a;font-size:.88rem}.detail-meta{color:#64748b}.detail-glyph{width:210px;height:210px;margin:0 auto .25rem}.empty-state{padding:1rem;background:#f8fafc;color:#64748b}@media(max-width:760px){.visual-row{grid-template-columns:1fr}.reference-panel{max-width:22rem}.comparison-grid{grid-template-columns:1fr}.details-heading-row{flex-direction:column}}
  .chart-panel {
    position: relative;
    z-index: 1;
  }

  .axis-label,
  .company-label {
    font-size: 15px;
  }

  .details {
    position: relative;
    z-index: 3;
    background: #f8fafc;
  }
</style>
