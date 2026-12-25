export {
  INK_DOCUMENT_FORMAT,
  INK_DOCUMENT_FORMAT_VERSION,
  AI_INK_DOCUMENT_FORMAT_VERSION,
  InkRuntimeError,
  LocalInkDocumentStore,
  assertInkDocumentIntegrity,
  createInkDocumentRecord,
  inkSvgChecksum,
  readInkDocumentForMerge,
  validateInkDocumentRecord,
  type InkDocumentRecord,
  type InkDocumentStore,
} from "./persistence.js";
export {
  createInkSelectionSnapshot,
  selectedComponentsToSvg,
} from "./selection.js";
export {
  ensurePersistentInkComponentIds,
  hasPersistentInkComponentId,
  inkComponentOrigin,
  type InkComponentOrigin,
} from "./component-identity.js";
export {
  INK_SELECTION_FORMAT,
  INK_SELECTION_FORMAT_VERSION,
  AI_INK_SELECTION_FORMAT_VERSION,
  LEGACY_INK_SELECTION_FORMAT_VERSION,
  REGION_INK_SELECTION_FORMAT_VERSION,
  TRANSIENT_COMPONENT_INK_SELECTION_FORMAT_VERSION,
  assertInkSelectionIntegrity,
  inkSelectionRectangleRegion,
  inkSelectionSourceExists,
  validateInkSelectionSnapshot,
  type InkSelectionBounds,
  type InkSelectionPoint,
  type InkSelectionRegion,
  type InkSelectionSnapshot,
} from "./selection-record.js";
export {
  InkRuntime,
  mountInkRuntime,
  type InkMode,
  type InkSelectionMode,
  type InkRuntimeState,
  type InkVectorComponent,
  type InkVectorUpdate,
  type MountInkRuntimeOptions,
} from "./runtime.js";
export { type InkZone } from "./ink-zones.js";
export { coalesceInkOccupiedBounds } from "./occupied-bounds.js";
export {
  PALM_REJECTION_WINDOW_MS,
  shouldIgnoreTouchForPalmRejection,
} from "./palm-rejection.js";
export {
  shouldArbitrateTouchMarquee,
  TOUCH_MARQUEE_CANCEL_PX,
  TOUCH_MARQUEE_HOLD_MS,
  TouchMarqueeArbiter,
  type TouchMarqueeActivation,
  type TouchMarqueePhase,
} from "./touch-marquee.js";
