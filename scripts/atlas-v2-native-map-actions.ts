import type { Page } from "playwright-core";

export async function ready(page: Page) {
  await page.waitForFunction(() => document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy") === "false");
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

export async function clickCell(page: Page, x: number, y: number) {
  const canvas = page.getByRole("region", { name: /^Map canvas:/ }).locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  await ready(page);
  const position = await canvas.evaluate((element, point) => {
    const bounds = element.getBoundingClientRect();
    const camera = JSON.parse(element.closest("[data-map-camera]")!.getAttribute("data-map-camera")!) as { x: number; y: number; zoom: number };
    return { x: bounds.width / 2 + (point.x + .5 - camera.x) * 64 * camera.zoom, y: bounds.height / 2 + (point.y + .5 - camera.y) * 64 * camera.zoom };
  }, { x, y });
  await canvas.click({ position });
  await ready(page);
}

export async function chooseTile(page: Page, name: string) {
  await page.getByLabel("Find tiles", { exact: true }).fill(name);
  await page.getByRole("button", { name, exact: true }).click();
}

export async function createMap(page: Page, name: string, family: string, background?: string, scale?: "au" | "ly", size: [number,number] = [64,48], settlement?: string) {
  const create = page.getByText("Create a map", { exact: true });
  if (!(await create.evaluate(node=>node.closest("details")!.open))) await create.click();
  await page.getByLabel("New map name", { exact: true }).fill(name);
  await page.getByLabel("Map type", { exact: true }).selectOption(family);
  await page.getByLabel("Width in cells", { exact: true }).fill(String(size[0]));
  await page.getByLabel("Height in cells", { exact: true }).fill(String(size[1]));
  if (settlement) await page.getByLabel("Settlement type", { exact: true }).fill(settlement);
  if (scale) {
    await page.getByLabel("Physical units", { exact: true }).selectOption(scale);
    await page.getByLabel("Physical width", { exact: true }).fill("64");
    await page.getByLabel("Physical height", { exact: true }).fill("48");
  }
  if (background !== undefined) await page.getByLabel("Starting terrain", { exact: true }).selectOption(background);
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await page.getByRole("region", { name: `Map canvas: ${name}`, exact: true }).waitFor();
  await page.locator("strong[role=status]").filter({ hasText: /^Saved.*revision 1$/ }).waitFor();
  await ready(page);
  return page.getByLabel("Open map", { exact: true }).inputValue();
}

export async function saveMap(page: Page, revision = 2) {
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.locator("strong[role=status]").filter({ hasText: new RegExp(`^Saved.*revision ${revision}$`) }).waitFor();
  await ready(page);
}

// Exercise legacy storage and full-resolution editing through native resize.
// The ordinary new-World form now stops at 1,024 × 512.
export async function expandLargeWorld(page:Page,width=32768,height=16384) {
  const section=page.getByText("Map size and resize",{exact:true});
  if(!await section.isVisible())await page.getByRole("button",{name:"Properties panel",exact:true}).click();
  await section.click();
  await page.getByText("Resize map",{exact:true}).click();
  await page.getByLabel("Proposed width",{exact:true}).fill(String(width));
  await page.getByLabel("Proposed height",{exact:true}).fill(String(height));
  await page.getByRole("button",{name:"Review resize",exact:true}).click();
  await page.getByText(new RegExp("^"+width+"×"+height+" cells")).waitFor({state:"attached"});
  await page.getByLabel("Brush size",{exact:true}).fill("1");
  await section.click();
  await page.getByRole("button",{name:"Fit map",exact:true}).click();
  await ready(page);
}
