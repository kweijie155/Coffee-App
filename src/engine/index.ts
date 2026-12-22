// The recommendation engine: pure functions, no React and no storage.
export { altitudeBand, agingGrindDrift, climateFactor, effectiveAge, prepareBean } from './bean';
export { DRINK_TYPES, drinkTarget, isSteamedMilk, type DrinkTarget, type DrinkType } from './drinks';
export { espresso, type EspressoOptions } from './espresso';
export { features, modifierApplies } from './features';
export {
  limitYield,
  replayFeedback,
  type FeedbackBag,
  type FeedbackShot,
  type ShotPlan,
  type Suggestion,
  type Taste,
  type TasteFlag,
  yieldLimits,
} from './feedback';
export { filterRecipe, type FilterOptions } from './filter';
export {
  nextMoves,
  normaliseTag,
  recommend,
  TRACE_TAGS,
  type EspressoCard,
  type FeedMethod,
  type Recommendation,
  type TraceTag,
  type UserProfile,
} from './recommend';
export { pyRound, roundTo } from './round';
export { defaultRules, type Rules } from './rules';
export { allowedState, flushPlan, tcaSetting, type FlushPlan, type TcaSetting } from './tca';
export type * from './types';
export { timeWindow } from './window';
