import { useRef, useState, type PointerEvent as RP, type ReactNode } from "react";
import { Trash2 } from "lucide-react";

type Props = {
  onDelete: () => void;
  onTap?: () => void;
  children: ReactNode;
  className?: string;
};

const ACTION_WIDTH = 84;
const TRIGGER = 96;
const TAP_SLOP = 10;

export function SwipeToDelete({ onDelete, onTap, children, className }: Props) {
  const [x, setX] = useState(0);
  const xRef = useRef(0);
  const [animating, setAnimating] = useState(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const dragging = useRef(false);
  const decided = useRef<"h" | "v" | null>(null);

  const update = (n: number) => {
    xRef.current = n;
    setX(n);
  };

  const onPointerDown = (e: RP<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startX.current = e.clientX;
    startY.current = e.clientY;
    dragging.current = true;
    decided.current = null;
    setAnimating(false);
  };

  const onPointerMove = (e: RP<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    if (decided.current === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      decided.current = Math.abs(dx) > Math.abs(dy) * 1.4 ? "h" : "v";
      if (decided.current === "h") {
        try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      }
    }
    if (decided.current !== "h") return;
    e.preventDefault();
    // only allow swipe left (negative)
    let next = Math.min(0, dx);
    if (next < -TRIGGER) {
      const extra = -next - TRIGGER;
      next = -(TRIGGER + extra * 0.4);
    }
    update(next);
  };

  const finish = (target: number, after?: () => void) => {
    setAnimating(true);
    update(target);
    if (after) window.setTimeout(after, 220);
  };

  const onPointerUp = (e: RP<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    try { (e.target as Element).releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    if (decided.current !== "h") {
      if (xRef.current !== 0) update(0);
      const dx = e.clientX - startX.current;
      const dy = e.clientY - startY.current;
      if (onTap && Math.hypot(dx, dy) <= TAP_SLOP) onTap();
      return;
    }
    if (xRef.current <= -TRIGGER) {
      finish(-600, onDelete);
    } else if (xRef.current < -ACTION_WIDTH * 0.6) {
      finish(-ACTION_WIDTH);
    } else {
      finish(0);
    }
  };

  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      <button
        type="button"
        onClick={() => finish(-600, onDelete)}
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-destructive text-destructive-foreground"
        style={{ width: Math.max(ACTION_WIDTH, -x) }}
        aria-label="Rimuovi"
      >
        <div className="flex flex-col items-center gap-0.5">
          <Trash2 className="size-5" strokeWidth={2.2} />
          <span className="text-[11px] font-semibold">Rimuovi</span>
        </div>
      </button>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          transform: `translate3d(${x}px,0,0)`,
          transition: animating ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
          touchAction: "pan-y",
        }}
        className="relative bg-background"
      >
        {children}
      </div>
    </div>
  );
}
