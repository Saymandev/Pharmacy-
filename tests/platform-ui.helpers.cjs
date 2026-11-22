/* eslint @typescript-eslint/no-require-imports: "off" */
const assert=require('node:assert/strict');

async function openPreferences(page){
 const trigger=page.locator('.platform-account-trigger');
 if(!(await page.locator('.platform-account-menu').isVisible()))await trigger.click();
 return page.locator('.platform-account-menu');
}

async function setPlatformLanguage(page,language){
 const menu=await openPreferences(page);
 await menu.locator('#platform-preference-language').selectOption(language);
 assert.equal(await menu.locator('#platform-preference-language').inputValue(),language);
 await page.locator('.platform-account-trigger').click();
}

async function togglePlatformTheme(page){
 const menu=await openPreferences(page);
 await menu.locator('.platform-account-action').first().click();
 await page.locator('.platform-account-trigger').click();
}

module.exports={openPreferences,setPlatformLanguage,togglePlatformTheme};
