// Для кода в браузере. Серверный код – в ./server.
export { emptyStrengthWeek, strengthTitle, type StrengthPlan } from "./model/strength";
export { markDemoNavigatorRead, loadMyProgram, programAudioSrc, programDeviceTimeZone } from "./api/my-program";
export { demoProgram } from "./model/demo-program";
export {
  awarenessPreview,
  isAudioPractice,
  isAwarenessPractice,
  isThinkingPractice,
  numberedSteps,
  opensPracticeScreen,
} from "./model/practice-screen";
