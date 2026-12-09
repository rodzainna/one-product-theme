import { afterEach, describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../assets/gift-card-recipient.js";

const render = () => {
  document.body.innerHTML = `
    <form>
      <gift-card-recipient>
        <label><input type="checkbox" name="properties[__shopify_send_gift_card_to_recipient]" value="true">Send as a gift</label>
        <fieldset hidden disabled>
          <label>Recipient email <input type="email" name="properties[Recipient email]" required></label>
          <label>Send on <input type="date" name="properties[Send on]" data-send-on></label>
          <input type="hidden" name="properties[__shopify_offset]" data-offset>
        </fieldset>
      </gift-card-recipient>
    </form>`;
  return document.querySelector("form");
};
const sent = (form) => [...new FormData(form).keys()];

afterEach(() => {
  document.body.innerHTML = "";
});

describe("gift card recipient", () => {
  test("sends no recipient fields until the checkbox is checked", () => {
    const form = render();
    expect(document.querySelector("fieldset").hidden).toBe(true);
    expect(sent(form)).toEqual([]);
  });

  test("checking it shows the fields and sends them, with the time zone offset", async () => {
    const form = render();
    await userEvent.click(page.getByLabelText("Send as a gift"));
    expect(document.querySelector("fieldset").hidden).toBe(false);
    await userEvent.type(
      page.getByLabelText("Recipient email"),
      "a@example.com",
    );
    const data = new FormData(form);
    expect(data.get("properties[__shopify_send_gift_card_to_recipient]")).toBe(
      "true",
    );
    expect(data.get("properties[Recipient email]")).toBe("a@example.com");
    expect(data.get("properties[__shopify_offset]")).toBe(
      String(new Date().getTimezoneOffset()),
    );
  });

  test("unchecking it stops sending them again", async () => {
    const form = render();
    const box = page.getByLabelText("Send as a gift");
    await userEvent.click(box);
    await userEvent.click(box);
    expect(sent(form)).toEqual([]);
  });

  test("the send date runs from today to 90 days ahead", () => {
    render();
    const input = document.querySelector("[data-send-on]");
    const days = (Date.parse(input.max) - Date.parse(input.min)) / 86_400_000;
    expect(days).toBe(90);
    const today = new Date();
    const local = new Date(
      today.getTime() - today.getTimezoneOffset() * 60_000,
    );
    expect(input.min).toBe(local.toISOString().slice(0, 10));
  });

  describe("errors from Shopify", () => {
    const field = (id, name, type = "text") =>
      `<div class="field"><label for="${id}">${name}</label><input id="${id}" type="${type}" name="properties[${name}]" aria-describedby="${id}-hint"><p id="${id}-hint">Hint</p></div>`;
    const renderFields = () => {
      document.body.innerHTML = `<form><gift-card-recipient>
        <input type="checkbox" name="properties[__shopify_send_gift_card_to_recipient]" value="true">
        <fieldset hidden disabled>
          ${field("Email", "Recipient email", "email")}
          ${field("Message", "Message")}
          <div class="field"><input type="date" data-send-on name="properties[Send on]"></div>
          <input type="hidden" data-offset>
        </fieldset></gift-card-recipient></form>`;
      return document.querySelector("gift-card-recipient");
    };

    test("show under their fields, name the field, and move focus to the first", () => {
      const recipient = renderFields();
      recipient.querySelector("input[type=checkbox]").click();
      const shown = recipient.showErrors({
        message: ["is too long (maximum is 200 characters)"],
        email: ["Email is invalid"],
      });
      expect(shown).toBe(true);
      expect(document.getElementById("Email-error").textContent).toBe(
        "Email is invalid",
      );
      expect(document.getElementById("Message-error").textContent).toBe(
        "Message is too long (maximum is 200 characters)",
      );
      const email = document.getElementById("Email");
      expect(email.getAttribute("aria-invalid")).toBe("true");
      expect(email.getAttribute("aria-describedby")).toBe(
        "Email-hint Email-error",
      );
      expect(document.activeElement).toBe(email);
    });

    test("ignore a field the form doesn't have", () => {
      const recipient = renderFields();
      expect(recipient.showErrors({ unknown: ["is odd"] })).toBe(false);
      expect(document.querySelector(".field__error")).toBeNull();
    });

    test("report false when only some of the errors found a field", () => {
      const recipient = renderFields();
      const shown = recipient.showErrors({
        email: ["Email is invalid"],
        unknown: ["is odd"],
      });
      expect(shown).toBe(false);
      expect(document.getElementById("Email-error")).not.toBeNull();
    });

    test("clear on the next try, leaving the hint", () => {
      const recipient = renderFields();
      recipient.showErrors({ email: ["Email is invalid"] });
      recipient.clearErrors();
      const email = document.getElementById("Email");
      expect(document.querySelector(".field__error")).toBeNull();
      expect(email.hasAttribute("aria-invalid")).toBe(false);
      expect(email.getAttribute("aria-describedby")).toBe("Email-hint");
    });
  });
});
