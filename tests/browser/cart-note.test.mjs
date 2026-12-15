import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import criticalCss from "../../assets/critical.css?raw";
import drawerLiquid from "../../sections/cart-drawer.liquid?raw";

const drawerCss =
  drawerLiquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// What the drawer renders for the note toggle; the svg stands in for the chevron icon.
const render = ({ open = false, label = "Add a note" } = {}) => {
  document.body.innerHTML = `
    <style>${criticalCss} body { margin: 0 } ${drawerCss}</style>
    <div id="drawer" style="width: 320px">
      <details class="cart-drawer__note details-slide" ${open ? "open" : ""}>
        <summary>
          <span class="cart-drawer__note-label">${label}</span>
          <span class="cart-drawer__note-icon"><svg class="icon" aria-hidden="true" width="16" height="16"></svg></span>
        </summary>
        <textarea></textarea>
      </details>
    </div>`;
  const summary = document.querySelector("summary");
  return {
    summary,
    label: summary.querySelector(".cart-drawer__note-label"),
    icon: summary.querySelector(".cart-drawer__note-icon"),
  };
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the cart drawer note toggle", () => {
  test("the section renders the label, then the chevron icon, inside the summary", () => {
    const summary = drawerLiquid.match(/<summary>([\s\S]*?)<\/summary>/)[1];
    expect(summary).toMatch(
      /class="cart-drawer__note-label">[^<]*'cart\.note_toggle'[\s\S]*class="cart-drawer__note-icon">[^<]*'chevron-down'/,
    );
  });

  test("slides open with the shared details motion", () => {
    expect(drawerLiquid).toContain('class="cart-drawer__note details-slide"');
  });

  test("has no browser marker before its label", () => {
    const { summary, label } = render();
    expect(
      label.getBoundingClientRect().left - summary.getBoundingClientRect().left,
    ).toBeLessThan(1);
  });

  test("shows the chevron at the right edge of the row", () => {
    const { summary, icon } = render();
    expect(
      summary.getBoundingClientRect().right -
        icon.getBoundingClientRect().right,
    ).toBeLessThan(1);
  });

  test("keeps the chevron inside the drawer when a translation is one long word", () => {
    const { icon } = render({
      label: "Supercalifragilisticexpialidocious".repeat(3),
    });
    const drawer = document.getElementById("drawer");
    expect(icon.getBoundingClientRect().right).toBeLessThanOrEqual(
      drawer.getBoundingClientRect().right,
    );
    expect(drawer.scrollWidth).toBeLessThanOrEqual(320);
  });

  test("takes the accent colour on hover, chevron too, without an underline", async () => {
    const { summary, label, icon } = render();
    document.body.style.cssText =
      "--color-foreground-muted: rgb(85, 85, 85); --color-accent: rgb(168, 65, 15); --duration-medium: 0s; --ease: ease";
    expect(getComputedStyle(label).color).not.toBe("rgb(168, 65, 15)");
    await userEvent.hover(summary);
    expect(getComputedStyle(label).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(icon).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(summary).textDecorationLine).toBe("none");
    await userEvent.unhover(summary);
    document.body.style.cssText = "";
  });

  test("keeps its label and chevron in the accent colour while open", () => {
    const { label, icon } = render({ open: true });
    document.body.style.cssText =
      "--color-accent: rgb(168, 65, 15); --duration-medium: 0s; --ease: ease";
    expect(getComputedStyle(label).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(icon).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(document.querySelector("textarea")).color).not.toBe(
      "rgb(168, 65, 15)",
    );
    document.body.style.cssText = "";
  });

  test("turns the chevron over while the note is open", () => {
    expect(getComputedStyle(render().icon).rotate).toBe("none");
    expect(getComputedStyle(render({ open: true }).icon).rotate).toBe("180deg");
  });
});
