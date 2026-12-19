type ChartTutorialStep<Focus, Action> = {
  message: string;
  focus: Focus;
  action?: Action;
};

type ChartGuide<Step> = {
  tutorial: Step[];
  analysis: Step[];
};

export type ScatterPlotMode = 'points' | 'hexbin';
export const ownershipMetricLabel = 'Percent of Estimated Owners';

export type ScatterTutorialStep = ChartTutorialStep<
  'reviews' | 'playtime' | 'sentiment' | 'filters',
  never
> & { plotMode?: ScatterPlotMode; resetView?: boolean; exampleGameIds?: readonly number[]; takeaway?: string };

export type HeatmapTutorialStep = ChartTutorialStep<
  'controls' | 'heatmaps' | 'cell' | 'featured' | 'merge',
  'cell' | 'featured' | 'merge'
> & { metric?: 'reviews' | 'sales'; showDifference?: boolean };

const scatterTutorial: ScatterTutorialStep[] = [
  {
    focus: 'reviews',
    message: 'Orange marks indie games and blue marks non-indie games. In Hexbin view, each hexagon groups nearby games. Darker hexagons contain more games. Hover over one to see the share of each group it contains.'
  },
  {
    focus: 'reviews',
    plotMode: 'hexbin',
    message: 'The review count axes use a log scale, so equal distances represent equal multiples. Scroll over a panel to zoom, then hold the left mouse button and drag to pan. Reset all plots zoom restores the full view.'
  },
  {
    focus: 'filters',
    message: 'Use the filters at the top to set a minimum review count and drag the two handles to choose a price range. Both filters apply to all three plots.'
  },
  {
    focus: 'filters',
    message: 'If you want to explore individual games, use the Points button above the plots.'
  }
];

const priceComparisonGameIds = [413150, 1091500]; // Stardew Valley, Cyberpunk 2077

const scatterAnalysis: ScatterTutorialStep[] = [
  {
    focus: 'reviews',
    plotMode: 'hexbin',
    resetView: true,
    message: 'Indie games are more concentrated below $20, where both groups show a wide spread in review counts.',
    takeaway: 'That spread shows how lower-priced games can draw as many reviews as expensive ones.'
  },
  {
    focus: 'reviews',
    plotMode: 'hexbin',
    exampleGameIds: priceComparisonGameIds,
    message: 'Stardew Valley and Cyberpunk 2077 both drew over 800,000 reviews. Stardew Valley did so at about a quarter of the price.'
  },
  {
    focus: 'playtime',
    plotMode: 'hexbin',
    message: 'Among indie games under $20, average playtime ranges from a few hours to well over 100.',
    takeaway: 'So a lower-priced game can match a pricier one in average playtime.'
  },
  {
    focus: 'playtime',
    plotMode: 'hexbin',
    exampleGameIds: priceComparisonGameIds,
    message: 'Stardew Valley averages about 81 hours and Cyberpunk 2077 about 83 hours, putting both in the same playtime band.'
  },
  {
    focus: 'sentiment',
    plotMode: 'hexbin',
    message: 'Ratings vary widely below 100 reviews. At 10,000 or more, games in both panels tend to cluster near the top.',
    takeaway: 'Both indie and non-indie games can earn high ratings from thousands of players.'
  },
  {
    focus: 'sentiment',
    plotMode: 'hexbin',
    exampleGameIds: [1145360, 1593500], // Hades, God of War
    message: 'Hades and God of War each drew thousands of reviews and earned over 90% positive ratings.'
  }
];

const heatmapTutorial: HeatmapTutorialStep[] = [
  {
    focus: 'heatmaps',
    message: 'The left panel shows indie games and the right shows non-indie games. Each cell pairs a genre with a price range. Darker cells show a higher share of positive reviews, weighted by review count.'
  },
  {
    focus: 'heatmaps',
    action: 'cell',
    metric: 'reviews',
    message: 'Select a cell to see details for its genre in both panels.'
  },
  {
    focus: 'cell',
    message: 'The details show a top game from the highest-rated price range in each panel for the genre you selected.'
  },
  {
    focus: 'controls',
    action: 'featured',
    message: 'Pick a Featured game, such as Hades, to highlight its cells in the heatmap.'
  },
  {
    focus: 'featured',
    message: 'A game can appear in several genre rows. Its details show its price group, reviews, and playtime alongside the values in its highlighted cells.'
  },
  {
    focus: 'merge',
    action: 'merge',
    message: 'Choose Merge below the heatmaps to see the percentage-point difference between indie and non-indie games in each cell.'
  },
  {
    focus: 'heatmaps',
    showDifference: true,
    message: 'A positive number means indie games have the higher value in that cell. A negative number means non-indie games do. Split brings back the side-by-side panels.'
  },
  {
    focus: 'heatmaps',
    metric: 'sales',
    message: `${ownershipMetricLabel} shows how estimated owners in each genre are split among price ranges. It uses the midpoint of each game’s reported ownership range and includes free games.`
  }
];

const heatmapAnalysis: HeatmapTutorialStep[] = [
  {
    focus: 'heatmaps',
    metric: 'reviews',
    message: 'Indie games have a higher share of positive reviews in many genre and price combinations. Games priced from $0.01 to $19.99 often receive strong feedback in both groups.'
  },
  {
    focus: 'heatmaps',
    metric: 'sales',
    message: 'Games priced below $20 account for much of the estimated ownership in most indie genres. Sports and Massively Multiplayer show a different pattern.'
  },
  {
    focus: 'heatmaps',
    metric: 'sales',
    message: 'Non-indie ownership is generally spread more evenly across price ranges than indie ownership.'
  }
];

export const scatterGuide: ChartGuide<ScatterTutorialStep> = { tutorial: scatterTutorial, analysis: scatterAnalysis };
export const heatmapGuide: ChartGuide<HeatmapTutorialStep> = { tutorial: heatmapTutorial, analysis: heatmapAnalysis };

export function centerTutorialTarget(target: HTMLElement, inset: number, topInset = 0) {
  const frame = requestAnimationFrame(() => {
    const rect = target.getBoundingClientRect();
    const availableHeight = Math.max(100, window.innerHeight - inset - topInset);
    const top = Math.max(0, window.scrollY + rect.top - topInset - Math.max(0, (availableHeight - rect.height) / 2));
    window.scrollTo({
      top,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  });
  return () => cancelAnimationFrame(frame);
}
