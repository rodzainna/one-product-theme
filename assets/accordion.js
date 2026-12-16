// In the theme editor, selecting a question block opens its item. The event
// fires on the div Shopify wraps around the block, so the item is its child, or its grandchild in the product block.
document.addEventListener("shopify:block:select", (event) => {
  const item = event.target.querySelector?.(
    ":scope > .accordion__item, :scope > .product-accordion > .accordion__item",
  );
  if (item) item.open = true;
});
