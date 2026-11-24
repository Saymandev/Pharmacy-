"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode,type RefObject } from "react";
import { Filter, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-provider";
import {floatingPosition} from './floating-position';

type FilterProps={children:ReactNode;className?:string;id?:string;onClose?:()=>void;anchorRef?:RefObject<HTMLButtonElement|null>;width?:number;label?:string;role?:"dialog"|"region"};
function FloatingFilters({ children, className = "", id, onClose,anchorRef,width:desiredWidth=760,label,role="region" }: FilterProps&{onClose:()=>void}) {
  const { t } = useLanguage();
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const trigger = anchorRef?.current??element.parentElement?.querySelector<HTMLButtonElement>('button.data-filter-button[aria-expanded="true"],button.data-filter-button');
    const anchor = trigger?.getBoundingClientRect() ?? element.parentElement!.getBoundingClientRect();
    Object.assign(element.style,{width:`${Math.min(desiredWidth,window.innerWidth-24)}px`,bottom:'auto',maxHeight:'none'});
    element.showPopover();
    const position=floatingPosition(anchor,{width:window.innerWidth,height:window.innerHeight},{width:desiredWidth,height:element.scrollHeight});
    Object.assign(element.style,{left:`${position.left}px`,top:`${position.top}px`,maxHeight:`${position.maxHeight}px`});
    element.querySelector<HTMLElement>('select:not(:disabled),input:not(:disabled),button[type="submit"]')?.focus({preventScroll:true});
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !element!.contains(event.target) && !trigger?.contains(event.target)) latest.current();
    }
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.target instanceof Element && event.target.closest(".ui-select-popup, .tenant-reference-popup")) return;
      event.preventDefault(); event.stopPropagation(); latest.current(); trigger?.focus();
    }
    function resize() { latest.current(); }
    function scrollAway(event: Event) { if (event.target instanceof Node && !element!.contains(event.target)) latest.current(); }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    document.addEventListener("scroll", scrollAway, true);
    document.addEventListener("wheel", scrollAway, { capture: true, passive: true });
    return () => { element.hidePopover(); document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key, true); window.removeEventListener("resize", resize); window.visualViewport?.removeEventListener("resize", resize); document.removeEventListener("scroll", scrollAway, true); document.removeEventListener("wheel", scrollAway, true); };
  }, [anchorRef,desiredWidth]);
  return <div ref={panel} id={id} popover="manual" className={`floating-filter ${className}`} role={role} aria-label={label??t("Filters")}><div className="floating-filter-heading"><strong><Filter size={16}/>{t("Filters")}</strong><button type="button" aria-label={t("Close filters")} onClick={onClose}><X size={17}/></button></div>{children}</div>;
}

export function FilterPopover({ children, className, id, onClose,anchorRef,width,label,role }: FilterProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  if (onClose) return <FloatingFilters className={className} id={id} anchorRef={anchorRef} width={width} label={label} role={role} onClose={onClose}>{children}</FloatingFilters>;
  return <div className="filter-popover-control"><button ref={trigger} type="button" className="data-filter-button" aria-expanded={open} onClick={() => setOpen(value => !value)}><Filter size={16}/>{t("Filters")}</button>{open && <FloatingFilters className={className} id={id} anchorRef={trigger} width={width} label={label} role={role} onClose={() => {setOpen(false);trigger.current?.focus({preventScroll:true});}}>{children}</FloatingFilters>}</div>;
}
