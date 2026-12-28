// The recommendation engine: pure functions, no React and no storage.
export { altitudeBand, agingGrindDrift, climateFactor, effectiveAge, prepareBean } from './bean';
export { espressoSource, filterRule, grinderIn, grindWords, onDial, recipeName, withRecipes, type OnDial } from './convert';
export { DRINK_TYPES, drinkTarget, isSteamedMilk, type DrinkTarget, type DrinkType } from './drinks';
export { doseLimits, espresso, finestSetting, predictedSetting, type EspressoOptions } from './espresso';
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
export {
  bagShift,
  coinTest,
  fitAging,
  fitSensitivity,
  onlyGrindChanged,
  pauseUnrepeatable,
  repeatGap,
  tasteWeight,
  timeAt,
  timeFromLeverUp,
  usableTimes,
  type AgedShot,
  type AgingSlope,
  type BagShift,
  type CoinMark,
  type Sensitivity,
} from './learn';
export { filterGrindSteps, filterRecipe, foundGrind, normaliseFilterAnchor, type FilterOptions, type OwnRecipe } from './filter';
export {
  brewMoves,
  DRAINED,
  DRAWDOWNS,
  drawdownFromTime,
  replayBrews,
  totalTimeRange,
  type BrewBag,
  type BrewPlan,
  type BrewSuggestion,
  type Drawdown,
  type FeedbackBrew,
  valveOpensAt,
} from './brewFeedback';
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
export { defaultRules, type FilterStep, type Good, type LibraryRecipe, type Rules, type TasteWord, type UpkeepJob, type Way } from './rules';
export { allowedState, flushPlan, stateDegrees, tcaSetting, type FlushPlan, type TcaSetting } from './tca';
export type * from './types';
export { mmss, shiftWindow, timeWindow } from './window';
