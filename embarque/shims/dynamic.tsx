import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

// Remplace `next/dynamic` : React.lazy + Suspense (pas de rendu serveur dans une appli).
type Loaded<P> = ComponentType<P> | { default: ComponentType<P> };
export default function dynamic<P extends object>(loader: () => Promise<Loaded<P>>, opts?: { loading?: () => ReactNode; ssr?: boolean }) {
  const L = lazy(async () => {
    const m = await loader();
    return { default: (typeof m === "function" ? m : m.default) as ComponentType<P> };
  });
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={opts?.loading?.() ?? null}>
        <L {...props} />
      </Suspense>
    );
  };
}
