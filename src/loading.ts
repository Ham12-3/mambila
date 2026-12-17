// Loading screen (phase 9): the title, a progress bar and what is loading, over the canvas until the first
// frame is drawn. Progress is by steps, each with a rough share of the wait (measured on the dev server).

export interface Loading {
  /** Mark a step as finished. */
  done(step: string): void;
  /** Lift the screen: at once (captures) or with a short fade. */
  lift(fade: boolean): void;
}

export function createLoading(steps: Record<string, number>): Loading {
  const screen = document.getElementById("loading")!;
  const bar = screen.querySelector<HTMLElement>(".bar > div")!;
  const status = screen.querySelector<HTMLElement>(".status")!;
  const total = Object.values(steps).reduce((a, b) => a + b, 0);
  const left = new Map(Object.entries(steps));
  let got = 0;
  const show = () => {
    bar.style.width = `${Math.round((100 * got) / total)}%`;
    const downloads = [...left.keys()].filter((k) => k !== "shaders");
    status.textContent = downloads.length ? `Loading ${downloads.join(", ")}…` : "Preparing the scene…";
  };
  show();
  return {
    done(step) {
      const w = left.get(step);
      if (w === undefined) return;
      left.delete(step);
      got += w;
      show();
    },
    lift(fade) {
      if (!fade) { screen.remove(); return; }
      screen.classList.add("lifted");
      setTimeout(() => screen.remove(), 700);
    },
  };
}
