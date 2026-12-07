import {expect,test} from '@playwright/test'

// 투명 픽셀은 테스트 응답에만 주입해 원화를 배포하지 않고 레이어 배선을 확인한다.
test('레이어 모션, 카메라, 움직임 줄이기',async({page})=>{
 const pixel='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
 await page.route('**/theme.json',route=>route.fulfill({json:{
   size:[1200,1800],background:pixel,window:pixel,light:pixel,foreground:pixel,cup:[27,68],
   hostFocus:[64,48],shelfFocus:[19,40],host:'hosts/owner/character.json'
 }}))
 await page.route('**/character.json',route=>route.fulfill({json:{
   body:pixel,eyesClosed:pixel,smile:pixel,arm:pixel,armPivot:[60,65]
 }}))
 await page.goto('./')
 await expect(page.locator('.blink')).toHaveCSS('animation-name','blink')
 await expect(page.locator('.person')).toHaveCSS('animation-name','breathe')
 await expect(page.locator('.steam i').first()).toHaveCSS('animation-name','steam')
 await page.getByRole('link',{name:'주인과 이야기하기'}).tap()
 await expect(page.locator('.arm')).toHaveCSS('animation-name','wave')
 await expect(page.locator('.smile')).toHaveCSS('opacity','1')
 await expect(page.locator('.canvas')).toHaveCSS('transform',/1\.22/)
 const hostOrigin=await page.locator('.canvas').evaluate(el=>getComputedStyle(el).transformOrigin)
 await page.getByRole('link',{name:'책장',exact:true}).tap()
 await expect.poll(()=>page.locator('.canvas').evaluate(el=>getComputedStyle(el).transformOrigin)).not.toBe(hostOrigin)
 await page.getByRole('link',{name:'마이카페'}).tap()
 await page.getByRole('checkbox').check()
 await expect(page.locator('.person')).toHaveCSS('animation-name','none')
})
