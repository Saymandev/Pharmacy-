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

async function directoryAction(page,label){await page.getByRole('button',{name:'Directory actions',exact:true}).click();await page.getByRole('menu',{name:'Directory actions',exact:true}).getByRole('menuitem',{name:label,exact:true}).click();}
async function shopAction(page,label){const detail=page.getByRole('region',{name:'Shop details',exact:true});await detail.getByRole('button',{name:'Shop actions',exact:true}).click();await detail.getByRole('menu',{name:'Shop actions',exact:true}).getByRole('menuitem',{name:label,exact:true}).click();}
async function expectShopAction(page,label){const detail=page.getByRole('region',{name:'Shop details',exact:true});await detail.getByRole('button',{name:'Shop actions',exact:true}).click();await detail.getByRole('menuitem',{name:label,exact:true}).waitFor();await page.keyboard.press('Escape');}
module.exports={directoryAction,shopAction,expectShopAction,openPreferences,setPlatformLanguage,togglePlatformTheme};
