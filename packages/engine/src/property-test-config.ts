/**
 * Shared parameters for property-based tests (fast-check), see ADR 0008.
 * A fixed seed and a bounded number of runs keep the tests fast and reproducible
 * in CI; a failure prints the counterexample and can be replayed with this seed.
 * Deliberately not annotated with `Parameters`, which is generic over the property.
 */
export const PROPERTY_TEST_PARAMETERS = { seed: 20240601, numRuns: 200 };
