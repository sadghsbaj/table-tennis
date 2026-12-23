export type MatchFormat = 'singles' | 'doubles'

export function localLineup(format: MatchFormat) {
  return format === 'singles'
    ? { home: ['player'], away: ['bot'] } as const
    : { home: ['player', 'bot'], away: ['bot', 'bot'] } as const
}
