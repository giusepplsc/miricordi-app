import { useNavigate } from "@tanstack/react-router";
import { useRef, useState, type PointerEvent as RP, type ReactNode } from "react";
import { Check, Trash2 } from "lucide-react";

type Props = {
  id: string;
  onDelete: (id: string) => void;
  onComplete: (id: string) => void;
  children: ReactNode;
  /** Classi sul wrapper esterno (overflow clip + shadow). */
  className?: string;
  /** Classi sul layer interno che si muove (background, bordo). Importante per evitare che i pulsanti d'azione traspaiano durante lo swipe. */
  surfaceClassName?: string;
};

const ACTION_WIDTH = 88;
const TRIGGER = 120;

export function SwipeableReminder({ id, onDelete, onComplete, children, className = "", surfaceClassName = "bg-card" }: Props) {
  const navigate = useNavigate();
  const [x, setX] = useState(0);
  const xRef = useRef(0);
  const [animating, setAnimating] = useState(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const dragging = useRef(false);
  const decided = useRef<"h" | "v" | null>(null);
  const moved = useRef(false);

  const updateX = (next: number) => {
    xRef.current = next;
    setX(next);
  };

  const onPointerDown = (e: RP<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startX.current = e.clientX;
    startY.current = e.clientY;
    dragging.current = true;
    decided.current = null;
    moved.current = false;
    setAnimating(false);
  };

  const onPointerMove = (e: RP<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    // Any meaningful movement disqualifies a tap (iOS-like tolerance).
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      moved.current = true;
    }
    if (decided.current === null) {
      // Wait until the gesture is clearly directional before deciding.
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      // Bias toward vertical: only treat as horizontal swipe if clearly sideways.
      decided.current = Math.abs(dx) > Math.abs(dy) * 1.4 ? "h" : "v";
      if (decided.current === "h") {
        try {
          (e.target as Element).setPointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
      }
    }
    if (decided.current !== "h") return;
    e.preventDefault();
    // rubber band beyond trigger
    let next = dx;
    if (Math.abs(dx) > TRIGGER) {
      const extra = Math.abs(dx) - TRIGGER;
      next = (dx > 0 ? 1 : -1) * (TRIGGER + extra * 0.4);
    }
    setX(next);
    xRef.current = next;
  };

  const finish = (target: number, after?: () => void) => {
    setAnimating(true);
    updateX(target);
    if (after) window.setTimeout(after, 220);
  };

  const onPointerUp = (e: RP<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    try {
      (e.target as Element).releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
    if (decided.current !== "h") {
      // treat as tap if no movement
      if (!moved.current) {
        navigate({ to: "/reminder/$id", params: { id } });
      }
      updateX(0);
      return;
    }
    const current = xRef.current;
    if (current <= -TRIGGER) {
      finish(-600, () => onDelete(id));
    } else if (current >= TRIGGER) {
      finish(600, () => onComplete(id));
    } else {
      finish(0);
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-2xl isolate ${className}`}>
      {/* Right action (revealed on swipe LEFT) */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-end pr-5 bg-destructive text-destructive-foreground z-0"
        style={{ width: Math.max(ACTION_WIDTH, -x) }}
        aria-hidden
      >
        <div className="flex flex-col items-center gap-1">
          <Trash2 className="size-5" strokeWidth={2.2} />
          <span className="text-[11px] font-semibold">Elimina</span>
        </div>
      </div>
      {/* Left action (revealed on swipe RIGHT) */}
      <div
        className="absolute inset-y-0 left-0 flex items-center justify-start pl-5 text-white z-0"
        style={{
          width: Math.max(ACTION_WIDTH, x),
          backgroundColor: "oklch(0.72 0.17 152)",
        }}
        aria-hidden
      >
        <div className="flex flex-col items-center gap-1">
          <Check className="size-5" strokeWidth={2.4} />
          <span className="text-[11px] font-semibold">Completa</span>
        </div>
      </div>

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
        className={`relative z-10 ${surfaceClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
