"use client";

// Squelette de chargement d'une page du parcours (2026-12-13, demande de l'utilisateur) : affiché seulement
// pendant un vrai chargement (premier affichage de l'appli, connexion lente, vérification du compte d'un
// chapitre), à la forme de la page qui arrive. Jamais quand on change de page : ça reste instantané.


function Bone({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`page-bone rounded-2xl ${className}`} style={style} />;
}

export function PageSkeleton({ view }: { view: string }) {
  return (
    <div role="status" aria-label="Chargement de la page" className="flex flex-col gap-5">
      {view === "home" ? (
        <>
          <Bone className="-mx-5 -mt-10 rounded-none md:mx-0 md:mt-0 md:rounded-2xl" style={{ height: "min(62svh, 240px)" }} />
          <Bone className="h-[170px]" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Bone key={i} className="h-[118px]" />)}
          </div>
        </>
      ) : view === "chapter" ? (
        <>
          <Bone className="h-4 w-48" />
          <Bone className="h-10 w-3/4" />
          <Bone className="h-[96px]" />
          <Bone className="h-[260px]" />
          <Bone className="h-[200px]" />
        </>
      ) : (
        <>
          <Bone className="h-10 w-1/2" />
          <Bone className="h-4 w-2/3" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => <Bone key={i} className="h-[150px]" />)}
          </div>
          <Bone className="h-[220px]" />
        </>
      )}
    </div>
  );
}
