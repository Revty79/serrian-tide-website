import type {Page} from "playwright-core";

export async function openOfficialArtwork(page:Page,base:string,name:string) {
  await page.goto(base+"/admin/artwork");
  await page.getByLabel("Search artwork",{exact:true}).fill(name);
  const results=page.getByRole("list",{name:"Artwork results"});
  await results.getByRole("button",{name:new RegExp("^"+name.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")+"(?:\\s|$)")}).click();
  await page.getByRole("region",{name:"Selected artwork inspector"}).getByRole("heading",{name,exact:true}).waitFor();
}
export async function confirmOfficialAvailability(page:Page,button:"Archive artwork"|"Restore artwork"|"Archive collection"|"Restore collection") {
  if (button.endsWith("collection")) await page.getByText("Collection availability",{exact:true}).click();
  await page.getByRole("button",{name:button,exact:true}).click();
  const review=page.getByRole("dialog",{name:/Review (archive|restore)/});
  await review.getByRole("checkbox",{name:"I confirm the change for the listed artwork."}).check();
  await review.getByRole("button",{name:button.startsWith("Archive")?"Confirm archive":"Confirm restore",exact:true}).click();
  await review.waitFor({state:"hidden"});
  await page.getByRole("status").filter({hasText:/^(Archived|Restored) \d+ artwork entr/}).waitFor();
}
