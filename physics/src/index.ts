export { NmtPhysicsModule } from './NmtPhysicsModule';
export {
  createLocalStorageAdapter,
  resolveDiagramUrl,
  type NmtPhysicsModuleProps,
  type NmtPhysicsSnapshot,
  type NmtPhysicsTab,
  type NmtStorageAdapter,
} from './lib/embed';
export {
  DEFAULT_STORAGE_PREFIX,
  getProgressStorageKey,
  getTrainerStorageKey,
  loadProgressWithAdapter,
  loadTrainerProgressWithAdapter,
  saveProgressWithAdapter,
  saveTrainerProgressWithAdapter,
} from './lib/storage';
export { EXAM_TESTS, PHYSICS_TEMPLATES, PROGRAM_TOPICS, SECTIONS } from './lib/database';
export { ALL_TRAINER_TASKS } from './lib/tasksLoader';
export {
  ALL_ARCHIVE_TASKS,
  ARCHIVE_BY_TEST,
  ARCHIVE_WITH_DUAL_IMAGES,
  ARCHIVE_WITH_IMAGES,
} from './lib/archiveLoader';
export type {
  ArchiveMatchItem,
  ArchiveTask,
  ArchiveTaskKind,
  ExamTest,
  PhysicsTemplate,
  ProgramTopic,
  ProgressState,
  TrainerProgress,
  TrainerTask,
} from './types/physics';
