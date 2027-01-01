import {
  type KeyboardEvent,
  type RefObject,
  type ToggleEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/** Distance in pixels between the button and its menu, and between the menu and the window. */
const GAP = 6;
const EDGE = 8;

/** Below the button when there is room, else above it, and always inside the window. */
function place(button: HTMLElement | null, menu: HTMLElement | null) {
  if (!button || !menu) {
    return;
  }

  const at = button.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = menu;
  const fitsBelow = at.bottom + GAP + height < innerHeight;
  const top = fitsBelow ? at.bottom + GAP : at.top - GAP - height;

  menu.style.top = `${Math.max(EDGE, top)}px`;
  menu.style.left = `${Math.min(innerWidth - width - EDGE, Math.max(EDGE, at.right - width))}px`;
  menu.style.visibility = "";
}

const visibleItems = (menu: HTMLElement | null) =>
  [...(menu?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])].filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0,
  );

/** Which item a key leads to, or undefined when the key does not move through the menu. */
const target = (key: string, current: number, count: number) =>
  ({
    ArrowDown: current + 1,
    ArrowRight: current + 1,
    ArrowUp: current - 1,
    ArrowLeft: current - 1,
    Home: 0,
    End: count - 1,
  })[key];

/** Opening, closing, placing and keyboard control of a popover menu. */
export function useMenu(
  button: RefObject<HTMLButtonElement | null>,
  popover: RefObject<HTMLDivElement | null>,
) {
  const id = useId();
  const [open, setOpen] = useState(false);
  /** Where the button was when its menu was placed. */
  const placedAt = useRef<DOMRect>(undefined);
  const close = useCallback(() => {
    if (popover.current?.matches(":popover-open")) {
      popover.current.hidePopover();
    }
  }, [popover]);

  useEffect(() => {
    if (!open) {
      return;
    }

    // Close when the button moves away from its menu. Other scrolling is fine, and so is the late
    // report of a scroll from just before the menu opened.
    const onScroll = () => {
      const now = button.current?.getBoundingClientRect();
      const then = placedAt.current;

      if (!now || !then || now.top !== then.top || now.left !== then.left) {
        close();
      }
    };

    addEventListener("scroll", onScroll, { capture: true, passive: true });
    addEventListener("resize", close);

    return () => {
      removeEventListener("scroll", onScroll, { capture: true });
      removeEventListener("resize", close);
    };
  }, [open, close, button]);

  // The browser shows a menu before it reports it open, and only an open menu can be measured.
  // Without this it would flash in the corner, or where it was last time.
  const onBeforeToggle = (e: ToggleEvent<HTMLDivElement>) => {
    if (e.newState === "open") {
      e.currentTarget.style.visibility = "hidden";
    }
  };

  const onToggle = (e: ToggleEvent<HTMLDivElement>) => {
    const isOpen = e.newState === "open";

    setOpen(isOpen);

    if (!isOpen) {
      return;
    }

    place(button.current, popover.current);
    placedAt.current = button.current?.getBoundingClientRect();
    const items = visibleItems(popover.current);

    (items.find((el) => el.ariaCurrent) ?? items[0])?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Tab") {
      return close();
    }

    const items = visibleItems(popover.current);
    const current = items.indexOf(document.activeElement as HTMLElement);
    const to = target(e.key, current, items.length);

    if (to === undefined) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    items[(to + items.length) % items.length]?.focus();
  };

  return { id, open, close, onBeforeToggle, onToggle, onKeyDown };
}
