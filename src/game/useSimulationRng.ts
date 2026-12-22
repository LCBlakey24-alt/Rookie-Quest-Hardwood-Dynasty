import { useMemo, useRef } from 'react';
import { createSeededRng } from './rng';

const drawCount = (value: number) => Number.isSafeInteger(value) && value >= 0 ? value : 0;

export function useSimulationRng(seed: number, initialCalls: number) {
  const calls = drawCount(initialCalls);
  const rngCallsRef = useRef(calls);
  const simulationRngBase = useRef(createSeededRng(seed, calls));

  const rng = useMemo(() => () => {
    rngCallsRef.current += 1;
    return simulationRngBase.current();
  }, []);

  function reset(nextSeed: number, nextCalls = 0) {
    rngCallsRef.current = drawCount(nextCalls);
    simulationRngBase.current = createSeededRng(nextSeed, rngCallsRef.current);
  }

  return {
    rng,
    reset,
    rngCallsRef,
  };
}
