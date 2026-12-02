type ChartTutorialStep<Focus, Action> = {
  message: string;
  focus: Focus;
  action?: Action;
};

export type ScatterPlotMode = 'points' | 'hexbin';

export type ScatterTutorialStep = ChartTutorialStep<
  'controls' | 'reviews' | 'playtime' | 'sentiment',
  ScatterPlotMode | 'point'
> & { plotMode?: ScatterPlotMode };

export type HeatmapTutorialStep = ChartTutorialStep<
  'controls' | 'heatmaps' | 'cell' | 'featured' | 'merge',
  'cell' | 'featured' | 'merge'
> & { showOwnership?: boolean; showDifference?: boolean };

export const scatterTutorial: ScatterTutorialStep[] = [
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
    message: 'Indie games cluster at lower prices, yet some attract as many reviews as more expensive non-indie titles. The review axis uses a log scale, so equal steps represent equal multiples.'
  },
  {
    focus: 'playtime',
    plotMode: 'hexbin',
    message: 'Lower-priced games in both groups can match the average playtime of expensive titles. Scroll over a panel to zoom in, then hold the left mouse button and drag to move around.'
  },
  {
    focus: 'sentiment',
    plotMode: 'hexbin',
    message: 'Both groups have highly rated games. Titles with more reviews tend to cluster toward higher positive-review percentages. The number of reviews measures how much feedback a game received.'
  },
  {
    focus: 'sentiment',
    message: 'Explore with the review count and price sliders below the plots. Use Reset all plots zoom at the top to return to the full view.'
  }
];

export const heatmapTutorial: HeatmapTutorialStep[] = [
  {
    focus: 'heatmaps',
    message: 'The left panel shows indie games and the right shows non-indie games. Each cell pairs a genre with a price range. Darker cells show a higher share of positive reviews, weighted by review count.'
  },
  {
    focus: 'heatmaps',
    action: 'cell',
    message: 'Select a cell to see details for its genre in both panels.'
  },
  {
    focus: 'cell',
    message: 'The details show a top game from the highest-rated price range in each panel for that genre. Across many cells, indie games have a higher share of positive reviews.'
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
    showOwnership: true,
    message: 'Switching to Ownership share shows how a genre’s estimated owners are distributed across price ranges. Games below $20 account for much of the estimated ownership in most indie genres.'
  },
  {
    focus: 'heatmaps',
    message: 'Non-indie ownership is generally spread more evenly across prices. The estimates use the midpoint of each game’s reported ownership range and include free games.'
  }
];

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
