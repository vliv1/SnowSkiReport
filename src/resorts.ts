export interface Resort {
  id?: string; name: string; region: string; lat: number; lon: number; snow?: number; temp?: number; hue: number
}
export const resorts: (Resort & {snow:number; temp:number})[] = [
  { name: 'Whistler Blackcomb', region: 'British Columbia, Canada', lat: 50.115, lon: -122.95, snow: 12, temp: 21, hue: 0 },
  { name: 'Vail', region: 'Colorado, USA', lat: 39.61, lon: -106.36, snow: 8, temp: 18, hue: 25 },
  { name: 'Niseko United', region: 'Hokkaido, Japan', lat: 42.85, lon: 140.65, snow: 16, temp: 16, hue: -20 },
  { name: 'Chamonix', region: 'Haute-Savoie, France', lat: 45.92, lon: 6.87, snow: 9, temp: 24, hue: 48 },
  { name: 'Wisp Resort', region: 'Maryland, USA', lat: 39.56, lon: -79.36, snow: 4, temp: 29, hue: -12 },
  { name: 'Whitetail', region: 'Pennsylvania, USA', lat: 39.74, lon: -77.93, snow: 3, temp: 30, hue: 15 },
  { name: 'Liberty Mountain', region: 'Pennsylvania, USA', lat: 39.76, lon: -77.38, snow: 2, temp: 31, hue: 35 },
  { name: 'Snowshoe', region: 'West Virginia, USA', lat: 38.41, lon: -79.99, snow: 6, temp: 23, hue: -30 },
  { name: 'Seven Springs', region: 'Pennsylvania, USA', lat: 40.023, lon: -79.293, snow: 5, temp: 25, hue: 8 },
  { name: 'Timberline Mountain', region: 'West Virginia, USA', lat: 39.0425, lon: -79.399, snow: 7, temp: 22, hue: -25 },
  { name: 'Wintergreen Resort', region: 'Virginia, USA', lat: 37.93, lon: -78.942, snow: 3, temp: 32, hue: 30 },
]
export function miles(r: Resort, p: Pick<GeolocationCoordinates, 'latitude' | 'longitude'>) {
  const rad = Math.PI / 180
  const a = Math.sin((r.lat - p.latitude) * rad / 2) ** 2 +
    Math.cos(p.latitude * rad) * Math.cos(r.lat * rad) * Math.sin((r.lon - p.longitude) * rad / 2) ** 2
  return Math.round(7918 * Math.asin(Math.sqrt(Math.min(1, a))))
}
