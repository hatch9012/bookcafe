export type SocialState = {
  strategy: string
  questionsDeclined: boolean
  cardsDeclined: boolean
  topicDeclined: boolean
  briefTurns: number
  origin: 'unknown' | 'user' | 'host'
  understanding: 'unknown' | 'asked'
  lastContribution: 'listen' | 'share' | 'space'
  safety: boolean
}

export type TurnChoice = {
  id: string
  skills: string[]
  reason: string
  mode: string
  previous: string
  state: SocialState
  changes: {
    key: string
    from: string | boolean | number
    to: string | boolean | number
  }[]
  allowQuestion: boolean
  specificity: string
  cardReason: string
}
export const strategyVersion: string
export function freshSocial(): SocialState
export function chooseStrategy(
  input: string,
  prior?: SocialState,
  ct?: number,
  questions?: number,
): TurnChoice
export function relatedIds(choice: TurnChoice): string[]
export function instructionsFor(choice: TurnChoice): string
