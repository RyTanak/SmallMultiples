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

export type ScatterTutorialStep = ChartTutorialStep<
  'controls' | 'reviews' | 'playtime' | 'sentiment' | 'filters',
  ScatterPlotMode | 'point'
> & { plotMode?: ScatterPlotMode; resetView?: boolean };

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
    focus: 'controls',
    action: 'points',
    message: 'Choose Points to see the individual games. Look for labeled titles like Stardew Valley and Cyberpunk 2077.'
  },
  {
    focus: 'reviews',
    action: 'point',
    plotMode: 'points',
    message: 'Select a point in Price vs. Review Count.'
  },
  {
    focus: 'reviews',
    message: 'Selecting a point highlights the same game across all three plots. The tooltip shows its values for the plot you clicked.'
  },
  {
    focus: 'controls',
    action: 'hexbin',
    message: 'Choose Hexbin to group nearby games again. We’ll use this view to compare patterns across all three plots.'
  },
  {
    focus: 'reviews',
    plotMode: 'hexbin',
    message: 'The review count axes use a log scale, so equal distances represent equal multiples. Scroll over a panel to zoom, then hold the left mouse button and drag to pan. Reset all plots zoom restores the full view.'
  },
  {
    focus: 'filters',
    message: 'Use the review count and price sliders to filter all three plots at once.'
  }
];

const scatterAnalysis: ScatterTutorialStep[] = [
  {
    focus: 'reviews',
    plotMode: 'hexbin',
    resetView: true,
    message: 'Indie games cluster at lower prices, yet some attract as many reviews as more expensive non-indie titles. Review counts vary widely in both groups, so price alone tells us little about how much feedback a game receives.'
  },
  {
    focus: 'playtime',
    plotMode: 'hexbin',
    message: 'Lower-priced games in both groups can match the average playtime of expensive titles. Indie games span a wide range of average playtimes even at the lower end of the price scale.'
  },
  {
    focus: 'sentiment',
    plotMode: 'hexbin',
    message: 'Both groups have highly rated games. Titles with more reviews tend to cluster toward higher positive-review percentages. Indie games can compete with non-indie games on sentiment, even though they tend to have lower prices.'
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
    message: 'Ownership share shows how a genre’s estimated owners are distributed across price ranges. It uses the midpoint of each game’s reported ownership range and includes free games.'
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

export function centerTutorialTarget(target: HTMLElement, inset: number) {
  const frame = requestAnimationFrame(() => {
    const rect = target.getBoundingClientRect();
    const availableHeight = Math.max(100, window.innerHeight - inset);
    const top = Math.max(0, window.scrollY + rect.top - Math.max(0, (availableHeight - rect.height) / 2));
    window.scrollTo({
      top,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  });
  return () => cancelAnimationFrame(frame);
}
