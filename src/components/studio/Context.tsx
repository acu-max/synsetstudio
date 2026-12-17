export function Marked({ text }: { text: string }) {
  const parts = text.split(/(\[\[[^\[\]]+\]\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("[[") && p.endsWith("]]") ? (
          <mark key={i} className="rounded-sm bg-highlight px-1 font-semibold text-highlight-foreground">{p.slice(2, -2)}</mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function PriorityDot({ p }: { p: 1 | 2 | 3 }) {
  const cls = p === 1 ? "bg-priority-1" : p === 2 ? "bg-priority-2" : "bg-transparent";
  return <span className={`inline-block h-2.5 w-2.5 rounded-full border border-foreground/30 ${cls}`} />;
}
