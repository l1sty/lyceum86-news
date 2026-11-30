import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { Role } from "./model";

export type Asset3D =
  | Role
  | "bell"
  | "notebook"
  | "trophy"
  | "backpack"
  | "stamp-out"
  | "shield-heal"
  | "scan-lens"
  | "lock-out"
  | "card-back";

export const asset3d = (name: Asset3D) => `/mafia/art/3d/${name}.webp`;

export function Object3D({
  name,
  className = "",
  float = false,
  ring = false,
  eager = false,
}: {
  name: Asset3D;
  className?: string;
  float?: boolean;
  ring?: boolean;
  eager?: boolean;
}) {
  const classes = [
    "obj3d",
    float ? "obj3d--float" : "",
    ring ? "obj3d--ring" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} aria-hidden="true">
      <img
        src={asset3d(name)}
        alt=""
        decoding="async"
        loading={eager ? "eager" : "lazy"}
        draggable={false}
      />
    </span>
  );
}

/**
 * Lightweight 60fps pointer tilt for tactile Student ID Badges & Bento cards.
 * Respects prefers-reduced-motion automatically via CSS variables.
 */
export function useTilt<T extends HTMLElement>(maxDeg = 7) {
  const frame = useRef(0);

  function onPointerMove(e: ReactPointerEvent<T>) {
    if (e.pointerType === "touch") return;
    const el = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (clientX - rect.left) / rect.width - 0.5;
      const ny = (clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--ry", `${(nx * maxDeg * 2).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-ny * maxDeg * 2).toFixed(2)}deg`);
    });
  }

  function onPointerDown(e: ReactPointerEvent<T>) {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (rect.width && rect.height) {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--ry", `${(nx * maxDeg * 1.6).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-ny * maxDeg * 1.6).toFixed(2)}deg`);
    }
    el.style.setProperty("--press", "0.975");
  }

  function reset(e: ReactPointerEvent<T>) {
    if (frame.current) cancelAnimationFrame(frame.current);
    const el = e.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--press", "1");
  }

  return {
    onPointerMove,
    onPointerDown,
    onPointerUp: reset,
    onPointerLeave: reset,
    onPointerCancel: reset,
  };
}
