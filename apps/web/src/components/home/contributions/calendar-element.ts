import { requireElement } from "@/lib/dom";

class ContributionCalendar extends HTMLElement {
  connectedCallback() {
    const svg = requireElement<SVGSVGElement>(this, "svg");
    const days = Array.from(
      svg.querySelectorAll<SVGRectElement>("rect[data-level]")
    );
    const cursor = requireElement<SVGRectElement>(svg, "[data-cursor]");
    const status = requireElement(this, '[role="status"]');
    const tooltip = requireElement(this, "[data-tip]");
    const countLabel = requireElement(tooltip, "span");
    const dateLabel = requireElement(tooltip, "p:last-child");
    const dateFormat = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    const first = Number(svg.dataset.first);
    let active = -1;
    function selectDay(index: number) {
      if (index === active) {
        return;
      }
      active = index;
      const day = days[index];
      cursor.style.opacity = day ? "1" : "0";
      tooltip.hidden = !day;
      if (!day) {
        status.textContent = "";
        return;
      }
      const date = dateFormat.format((first + index) * 86_400_000);
      const { count } = day.dataset;
      status.textContent = `${date}: ${count} contributions`;
      countLabel.textContent = count ?? "";
      dateLabel.textContent = date;
      const x = day.x.baseVal.value;
      const y = day.y.baseVal.value;
      cursor.style.transform = `translate(${x - 1}px, ${y - 1}px)`;
      const scale = svg.clientWidth / svg.viewBox.baseVal.width;
      const left =
        (x + day.width.baseVal.value / 2) * scale - tooltip.offsetWidth / 2;
      const top =
        day.getBoundingClientRect().top < tooltip.offsetHeight + 16
          ? y * scale + 18
          : y * scale - tooltip.offsetHeight - 10;
      tooltip.style.transform = `translate(${Math.max(0, Math.min(left, svg.clientWidth - tooltip.offsetWidth))}px,${top}px)`;
    }
    const selectPointerDay = ({ target }: PointerEvent) => {
      if (target instanceof SVGRectElement) {
        selectDay(days.indexOf(target));
      }
    };
    svg.onpointerover = selectPointerDay;
    svg.onpointerdown = selectPointerDay;
    svg.onpointerleave = (event) => {
      if (event.pointerType === "mouse") {
        selectDay(-1);
      }
    };
    svg.onblur = () => selectDay(-1);
    svg.onkeydown = (event) => {
      const current =
        active < 0 ? Math.floor((days.length - 1) / 7) * 7 : active;
      const row = current % 7;
      const offsets: Record<string, number> = {
        ArrowLeft: -7,
        ArrowRight: 7,
        ArrowUp: row === 0 ? 0 : -1,
        ArrowDown: row === 6 ? 0 : 1,
      };
      if (event.key === "Escape") {
        return selectDay(-1);
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        selectDay(event.key === "Home" ? 0 : days.length - 1);
        return;
      }
      const offset = offsets[event.key];
      if (offset === undefined) {
        return;
      }
      event.preventDefault();
      selectDay(days[current + offset] ? current + offset : current);
    };
  }
}
customElements.define("contribution-calendar", ContributionCalendar);
