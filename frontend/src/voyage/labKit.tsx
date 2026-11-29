import { useEffect, useState, type ReactNode } from "react";

export const ease = [0.2, 0.7, 0.2, 1] as const;

export function Head({ k, title, right }: { k: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="lab-h">
      <div>
        <span className="lab-k">{k}</span>
        <b className="lab-t">{title}</b>
      </div>
      {right}
    </div>
  );
}

/**
 * Reveals a panel in `count` stages, one every `every` ms after `start` ms, faster at higher speeds.
 * Reduced motion shows the last stage at once. `reset` restarts the reveal (a new frame in the same panel).
 */
export function useStage(count: number, reduced: boolean, speed: number, reset: unknown, every = 650, start = 350) {
  const [stage, setStage] = useState(reduced ? count : 0);
  useEffect(() => {
    if (reduced) {
      setStage(count);
      return;
    }
    setStage(0);
    const k = 1 / Math.sqrt(speed);
    const timers = Array.from({ length: count }, (_, i) => setTimeout(() => setStage(i + 1), (start + i * every) * k));
    return () => timers.forEach(clearTimeout);
  }, [count, reduced, speed, reset, every, start]);
  return stage;
}

/** French number, ordinary spaces (like `money`), so the tests and the copy read the same. */
export const nf = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n).replace(/[  ]/g, " ");
