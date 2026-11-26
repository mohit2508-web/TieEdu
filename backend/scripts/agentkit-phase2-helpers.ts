// Re-exports for the phase 2 tests (keeps the test file's imports in one place).
export { LABS, Bm25Index, checkReadOnly, evaluateLab, numbersIn } from '../src/agentkit/serverKit';
export { HANDBOOK_CHUNKS as HANDBOOK_CHUNKS_FOR_TEST } from '../src/agentkit/kit/worlds/knowledge';
export { kiranaGold as kiranaGoldForTest } from '../src/agentkit/kit/worlds/kirana';
