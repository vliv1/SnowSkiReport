// These resorts use different pages and identifiers for snow and trail reports.
export const snowIds = new Map([['va', 1], ['wb', 80], ['ss', 585], ['wt', 0], ['lm', 206]])

export function snowSource(key:string, terrainUrl:string) {
  return snowIds.has(key) ? new URL('snow-and-weather-report.aspx', terrainUrl).href : terrainUrl
}
