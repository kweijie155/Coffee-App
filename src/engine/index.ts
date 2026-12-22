// The recommendation engine: pure functions, no React and no storage.
export { altitudeBand, agingGrindDrift, climateFactor, effectiveAge, prepareBean } from './bean';
export { espresso, type EspressoOptions } from './espresso';
export { features, modifierApplies } from './features';
export { filterRecipe, type FilterOptions } from './filter';
export { normaliseTag, recommend, TRACE_TAGS, type Recommendation, type TraceTag, type UserProfile } from './recommend';
export { pyRound, roundTo } from './round';
export { defaultRules, type Rules } from './rules';
export { tcaSetting, type TcaSetting } from './tca';
export type * from './types';
