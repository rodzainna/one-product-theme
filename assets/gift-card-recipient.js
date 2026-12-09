/**
 * Shows and enables the gift card recipient fields while their checkbox is checked, so
 * nothing is sent otherwise. Sets the shopper's time zone offset and limits the send date
 * to today through 90 days ahead (shopify.dev's gift card recipient guide).
 */
const isoDate = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

// Shopify names the field in its error keys; each maps to the input it came from.
const FIELDS = {
  email: "Recipient email",
  name: "Recipient name",
  message: "Message",
  send_on: "Send on",
};

export class GiftCardRecipient extends HTMLElement {
  connectedCallback() {
    this.checkbox = this.querySelector('input[type="checkbox"]');
    this.fields = this.querySelector("fieldset");
    this.checkbox.addEventListener("change", this.#sync);

    this.querySelector("[data-offset]").value = String(
      new Date().getTimezoneOffset(),
    );
    const sendOn = this.querySelector("[data-send-on]");
    const today = new Date();
    sendOn.min = isoDate(today);
    sendOn.max = isoDate(new Date(today.getTime() + 90 * 86_400_000));
    this.#sync();
  }

  disconnectedCallback() {
    this.checkbox.removeEventListener("change", this.#sync);
  }

  /** Shows Shopify's errors ({ email: ["is invalid"] }) under their fields; true if every one found its field. */
  showErrors(errors) {
    this.clearErrors();
    let all = true;
    for (const [key, messages] of Object.entries(errors ?? {})) {
      const input = this.querySelector(`[name="properties[${FIELDS[key]}]"]`);
      if (!input) {
        all = false;
        continue;
      }
      // Messages that don't name the field ("is too long") start in lower case: add its label.
      const label = input.labels[0].textContent.trim();
      const error = document.createElement("p");
      error.className = "field__error";
      error.id = `${input.id}-error`;
      error.textContent = [messages]
        .flat()
        .map(String)
        .map((message) =>
          /^\p{Ll}/u.test(message) ? `${label} ${message}` : message,
        )
        .join(" ");
      input.closest(".field").append(error);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute(
        "aria-describedby",
        `${input.getAttribute("aria-describedby") ?? ""} ${error.id}`.trim(),
      );
    }
    this.querySelector('[aria-invalid="true"]')?.focus();
    return all && this.querySelector('[aria-invalid="true"]') !== null;
  }

  clearErrors() {
    for (const error of this.querySelectorAll(".field__error")) {
      const input = error.closest(".field")?.querySelector("input, textarea");
      const rest = (input?.getAttribute("aria-describedby") ?? "")
        .split(" ")
        .filter((id) => id && id !== error.id);
      input?.removeAttribute("aria-invalid");
      if (rest.length) input.setAttribute("aria-describedby", rest.join(" "));
      else input?.removeAttribute("aria-describedby");
      error.remove();
    }
  }

  #sync = () => {
    const on = this.checkbox.checked;
    this.fields.hidden = !on;
    this.fields.disabled = !on;
  };
}

if (!customElements.get("gift-card-recipient")) {
  customElements.define("gift-card-recipient", GiftCardRecipient);
}
