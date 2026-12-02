import type { SteamGame } from '../../types';

export const featuredGameIds = [
  837470, // Untitled Goose Game
  319510, // Five Nights at Freddy's
  1313140, // Cult of the Lamb
  1145360, // Hades
  413150, // Stardew Valley
  1237320, // Sonic Frontiers
  1888930, // The Last of Us Part I
  1593500, // God of War
  582010, // Monster Hunter: World
  1091500 // Cyberpunk 2077
];

const featuredIds = new Set(featuredGameIds);

export const isFeaturedGame = (game: SteamGame) => featuredIds.has(game.app_id);
