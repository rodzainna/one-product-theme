import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import criticalCss from "../../assets/critical.css?raw";
import footerAbout from "../../blocks/_footer-about.liquid?raw";
import rating from "../../blocks/_product-rating.liquid?raw";
import announcement from "../../sections/announcement-bar.liquid?raw";
import article from "../../sections/article.liquid?raw";
import blog from "../../sections/blog.liquid?raw";
import compare from "../../sections/compare-table.liquid?raw";
import faq from "../../sections/faq.liquid?raw";
import header from "../../sections/header.liquid?raw";
import tile from "../../blocks/_tile.liquid?raw";
import password from "../../sections/password.liquid?raw";
import testimonials from "../../sections/testimonials.liquid?raw";
import cartLine from "../../snippets/cart-line.liquid?raw";
import filters from "../../snippets/collection-filters.liquid?raw";

const TEXT = "rgb(0, 0, 0)";
const ACCENT = "rgb(168, 65, 15)";

const css = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

const link = (name) => `<a class="${name}" href="#${name}">A link</a>`;

// The page loads critical.css first, then each section's own styles.
const hovered = async (liquid, html) => {
  document.body.innerHTML = `
    <style>${criticalCss} :root { --color-foreground: ${TEXT}; --color-accent: ${ACCENT}; --duration-medium: 0s; --ease: ease; } ${css(liquid)}</style>
    ${html}`;
  const element = document.querySelector("a");
  const before = getComputedStyle(element).color;
  await userEvent.hover(element);
  return [before, getComputedStyle(element).color];
};

afterEach(async () => {
  await userEvent.unhover(document.body);
  document.body.innerHTML = "";
});

describe("a text link changes colour on hover", () => {
  test.each([
    ["a plain link", "", `<a href="#plain">A link</a>`],
    ["the announcement", announcement, link("announcement__link")],
    [
      "a cart line's title",
      cartLine,
      `<h3 class="cart-line__title"><a href="#item">Item</a></h3>`,
    ],
    ["the comparison link", compare, link("compare__link")],
    ["the FAQ link", faq, link("faq__link")],
    ["the footer's store name", footerAbout, link("footer-about__name")],
    [
      "a card's title",
      "",
      `<div class="linked-card">${link("linked-card__link")}</div>`,
    ],
    ["the product rating", rating, link("product-rating")],
    ["the header's store name", header, link("site-header__logo")],
    ["the testimonials link", testimonials, link("testimonials__link")],
  ])("%s turns the accent colour", async (_, liquid, html) => {
    expect(await hovered(liquid, html)).toEqual([TEXT, ACCENT]);
  });

  test.each([
    ["back to the blog", article, link("article__back")],
    ["all posts", blog, link("blog__all")],
    ["clear all filters", filters, link("collection-filters__clear")],
    ["the password page's login", password, link("password__login")],
    [
      "a button drawn as a link",
      "",
      `<a class="link-button" href="#more">More info</a>`,
    ],
    ["a link in rich text", "", `<div class="rte">${link("in-text")}</div>`],
  ])(
    "%s, already in the accent colour, turns the text colour",
    async (_, liquid, html) => {
      expect(await hovered(liquid, html)).toEqual([ACCENT, TEXT]);
    },
  );
});

test("a link tile's title takes a tinge of the accent on hover", async () => {
  document.body.innerHTML = `
    <style>:root { --color-on-scrim: rgb(255, 255, 255); --color-accent: ${ACCENT}; --duration-medium: 0s; --ease: ease; } ${css(tile)}</style>
    <a class="tile" href="#tile"><div class="tile__text"><h3 class="tile__title">Shop</h3></div></a>`;
  const title = document.querySelector("h3");
  const before = getComputedStyle(title).color;
  await userEvent.hover(document.querySelector("a"));
  expect(getComputedStyle(title).color).not.toBe(before);
});
