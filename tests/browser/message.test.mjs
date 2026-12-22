import { afterEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import iconLiquid from "../../snippets/icon.liquid?raw";
import messageLiquid from "../../snippets/message.liquid?raw";
import newsletterLiquid from "../../blocks/_newsletter.liquid?raw";

const stylesheet = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )[1];

const tokens = (
  scheme,
) => `:root { --space-s: 12px; --control-pad-xs: 8px; --control-pad-s: 12px; --control-pad-m: 16px;
  --control-h-sm: 32px; --target-min: 24px; --text-small: 14px; --field-gap: 8px; --radius-input: 8px; --radius-full: 999px; --leading-normal: 1.5;
  --weight-ui: 600; --font-body: Arial, "Liberation Sans", sans-serif; --color-foreground: ${scheme.foreground};
  --color-background: ${scheme.background}; --color-success: ${scheme.success}; --color-error: ${scheme.error};
  --color-warning: ${scheme.warning}; --color-info: ${scheme.info}; }
  p, ul { margin: 0; }
  body { margin: 0; font: 16px var(--font-body); background: var(--color-background); color: var(--color-foreground); }`;
const light = {
  background: "#ffffff",
  foreground: "#1a1a1a",
  success: "#1c5c32",
  error: "#8f1f13",
  warning: "#7a4a00",
  info: "#1d4e89",
};
const dark = {
  background: "#181410",
  foreground: "#f4efe8",
  success: "#8fd6a0",
  error: "#ff9c8a",
  warning: "#ffd27a",
  info: "#9cc4ff",
};

const check = (size) =>
  `<svg class="icon${size ? " icon--sm" : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 5 5 9-10"/></svg>`;
const render = ({
  type = "success",
  body,
  scheme = light,
  dir = "ltr",
  size = "",
}) => {
  document.documentElement.dir = dir;
  document.body.innerHTML = `
    <style>${tokens(scheme)}${stylesheet(iconLiquid)}${stylesheet(messageLiquid)}</style>
    <div class="message message--${type}${size ? ` message--${size}` : ""}" role="${type === "error" ? "alert" : "status"}">
      <span class="message__badge">${check(size)}</span>
      <div class="message__body">${body}</div>
    </div>`;
  const box = (selector) =>
    document.querySelector(selector).getBoundingClientRect();
  return { box, style: (s) => getComputedStyle(document.querySelector(s)) };
};

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.dir = "ltr";
});

describe("the markup", () => {
  test("puts the icon inside a badge, a triangle for errors and warnings, an i for info, a tick for success", () => {
    expect(messageLiquid).toMatch(
      /<span class="message__badge">\s*{%-\s*if type == 'error' or type == 'warning'\s*-%}\s*{%-\s*render 'icon', name: 'alert'[\s\S]*?elsif type == 'info'\s*-%}\s*{%-\s*render 'icon', name: 'info'[\s\S]*?render 'icon', name: 'check'[\s\S]*?<\/span>/,
    );
  });

  test("announces only errors as alerts", () => {
    expect(messageLiquid).toMatch(/{% if type == 'error' %}\s*role="alert"/);
  });
});

describe("the small size", () => {
  test("the footer sign-up asks for it, for success and for errors", () => {
    expect(newsletterLiquid).toMatch(
      /render 'message', type: 'success',[^%]*size: 'small'/,
    );
    expect(newsletterLiquid).toMatch(
      /render 'message', type: 'error',[^%]*size: 'small'/,
    );
  });

  test("asks the icon for its sm size, which the icon snippet understands", () => {
    expect(messageLiquid).toMatch(
      /if size == 'small'\s*assign icon_size = 'sm'\s*endif/,
    );
    expect(messageLiquid).toContain("name: 'check', size: icon_size");
    expect(messageLiquid).toContain("name: 'alert', size: icon_size");
    expect(iconLiquid).toContain("if size == 'sm'");
  });

  test("shrinks the icon to 16px, centred in the 24px badge", () => {
    const ui = render({
      body: "<p>Thanks for subscribing.</p>",
      size: "small",
    });
    const icon = ui.box(".icon");
    const badge = ui.box(".message__badge");
    expect(icon.width).toBe(16);
    expect(icon.height).toBe(16);
    expect(icon.left + icon.width / 2).toBeCloseTo(
      badge.left + badge.width / 2,
      0,
    );
  });

  test("uses a 24px badge, small text and tighter padding", () => {
    const normal = render({ body: "<p>Thanks for subscribing.</p>" });
    const normalHeight = normal.box(".message").height;
    const ui = render({
      body: "<p>Thanks for subscribing.</p>",
      size: "small",
    });
    const badge = ui.box(".message__badge");
    expect(badge.width).toBe(24);
    expect(badge.height).toBe(24);
    expect(ui.style(".message__body p").fontSize).toBe("14px");
    expect(ui.style(".message").paddingTop).toBe("8px");
    expect(ui.box(".message").height).toBeLessThan(normalHeight - 12);
  });

  test("keeps the text centred on the badge and the edge on the start side", () => {
    const ui = render({
      body: "<p>Thanks for subscribing.</p>",
      size: "small",
    });
    const badge = ui.box(".message__badge");
    const text = ui.box(".message__body p");
    expect(text.top + text.height / 2).toBeCloseTo(
      badge.top + badge.height / 2,
      0,
    );
    expect(ui.style(".message").borderInlineStartWidth).toBe("4px");
  });
});

describe("the badge", () => {
  test("is a 32px circle with the icon centred in it", () => {
    const ui = render({ body: "<p>Thanks for subscribing.</p>" });
    const badge = ui.box(".message__badge");
    const icon = ui.box(".icon");
    expect(badge.width).toBe(32);
    expect(badge.height).toBe(32);
    expect(
      parseFloat(ui.style(".message__badge").borderTopLeftRadius),
    ).toBeGreaterThanOrEqual(16);
    expect(icon.left + icon.width / 2).toBeCloseTo(
      badge.left + badge.width / 2,
      0,
    );
    expect(icon.top + icon.height / 2).toBeCloseTo(
      badge.top + badge.height / 2,
      0,
    );
  });

  test.each([
    ["light", light],
    ["dark", dark],
  ])(
    "is filled with the message colour and the icon in the page colour, %s scheme",
    (_name, scheme) => {
      for (const [type, color] of [
        ["success", scheme.success],
        ["error", scheme.error],
        ["warning", scheme.warning],
        ["info", scheme.info],
      ]) {
        const ui = render({ type, body: "<p>Hi</p>", scheme });
        const probe = document.createElement("span");
        probe.style.color = color;
        document.body.append(probe);
        const expected = getComputedStyle(probe).color;
        probe.style.color = scheme.background;
        const background = getComputedStyle(probe).color;
        probe.remove();
        expect(ui.style(".message__badge").backgroundColor).toBe(expected);
        expect(ui.style(".message__badge").color).toBe(background);
      }
    },
  );
});

describe("the box", () => {
  test("has a thicker edge on the start side only, in the message colour", () => {
    const ui = render({ body: "<p>Hi</p>" });
    const style = ui.style(".message");
    expect(style.borderInlineStartWidth).toBe("4px");
    expect(style.borderInlineEndWidth).toBe("1px");
    expect(style.borderLeftColor).toBe("rgb(28, 92, 50)");
  });

  test("puts that edge on the right in a right-to-left page", () => {
    const ui = render({ body: "<p>Hi</p>", dir: "rtl" });
    expect(ui.style(".message").borderRightWidth).toBe("4px");
    expect(ui.style(".message").borderLeftWidth).toBe("1px");
  });
});

describe("the text", () => {
  test("a one-line message is centred on the badge and semibold", () => {
    const ui = render({ body: "<p>Thanks for subscribing.</p>" });
    const badge = ui.box(".message__badge");
    const text = ui.box(".message__body p");
    expect(text.top + text.height / 2).toBeCloseTo(
      badge.top + badge.height / 2,
      0,
    );
    expect(ui.style(".message__body p").fontWeight).toBe("600");
  });

  test("a list of errors keeps normal weight and starts level with the badge", () => {
    const ui = render({
      type: "error",
      body: "<ul><li>Email is invalid</li><li>Message can't be blank</li></ul>",
    });
    expect(ui.style(".message__body li").fontWeight).toBe("400");
    expect(ui.box(".message__badge").top).toBeLessThanOrEqual(
      ui.box(".message").top + 13,
    );
    expect(ui.box(".message__body").height).toBeGreaterThan(40);
  });

  test.each([320, 390])(
    "a very long word stays inside the box at %ipx",
    async (width) => {
      await page.viewport(width, 700);
      render({ body: `<p>${"Supercalifragilistic".repeat(6)}</p>` });
      const message = document
        .querySelector(".message")
        .getBoundingClientRect();
      expect(message.right).toBeLessThanOrEqual(width);
      expect(
        document.querySelector(".message__body p").getBoundingClientRect()
          .right,
      ).toBeLessThanOrEqual(message.right);
    },
  );

  test("a very long word in the error list stays inside the box too", async () => {
    await page.viewport(320, 700);
    render({
      type: "error",
      body: `<ul><li><a href="#">${"Supercalifragilistic".repeat(6)}</a></li></ul>`,
    });
    const message = document.querySelector(".message").getBoundingClientRect();
    expect(message.right).toBeLessThanOrEqual(320);
    expect(
      document.querySelector(".message__body li").getBoundingClientRect().right,
    ).toBeLessThanOrEqual(message.right);
  });
});
