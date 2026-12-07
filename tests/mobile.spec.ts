import {expect,test} from '@playwright/test'
test('카페 탐색, 대화, 독서 및 기기 저장',async({page},testInfo)=>{
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
 page.on('response',response=>{if(response.status()>=400)errors.push(response.url())})
 await page.goto('./')
 await expect(page.getByRole('heading',{name:'북카페'})).toBeVisible()
 await page.getByRole('link',{name:'주인과 이야기하기'}).tap()
 await page.getByRole('button',{name:'읽을 책을 찾고 있어요.'}).tap()
 await expect(page.getByText(/짧은 산문은/)).toBeVisible()
 await page.getByRole('link',{name:'홈',exact:true}).tap()
 await page.getByRole('link',{name:'다른 손님의 책 읽기'}).tap()
 await page.getByRole('link',{name:/비가 그친 자리/}).tap()
 await expect(page.getByRole('article')).toBeVisible()
 await page.goBack()
 await expect(page.getByRole('heading',{name:'책장'})).toBeVisible()
 await page.getByRole('link',{name:'내 이야기'}).tap()
 await page.getByLabel('오늘 남기고 싶은 문장').fill('창가의 자리')
 await page.getByRole('button',{name:'저장'}).tap()
 await page.reload()
 await expect(page.getByRole('textbox')).toHaveValue('창가의 자리')
 await page.getByRole('link',{name:'마이카페'}).tap()
 await page.getByRole('checkbox').check()
 await page.reload()
 await expect(page.getByRole('checkbox')).toBeChecked()
 await page.getByRole('checkbox').uncheck()
 await page.getByRole('link',{name:'홈',exact:true}).tap()
 await expect(page.locator('.background')).toHaveJSProperty('complete',true)
 await expect(page.locator('.background')).toHaveJSProperty('naturalWidth',1024)
 await page.screenshot({path:testInfo.outputPath('home.png')})
 const graphics=await page.locator('canvas').evaluate(canvas=>{
   const gl=(canvas as HTMLCanvasElement).getContext('webgl')
   return gl?.getParameter(gl.CURRENT_PROGRAM)?'WebGL':'정적 원화'
 })
 console.log(testInfo.project.name,'portrait renderer',graphics)
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
 expect(overflow).toBeFalsy()
 for(const link of await page.locator('nav a,.choices a').all()) {
   const box=await link.boundingBox()
   expect(box!.height).toBeGreaterThanOrEqual(44)
   expect(box!.y+box!.height).toBeLessThanOrEqual(page.viewportSize()!.height+1)
 }
 await page.waitForTimeout(300)
 const frames=await page.evaluate(async()=>{
   const times:number[]=[]
   let previous=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
   for(let i=0;i<60;i++){
     const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
     times.push(now-previous);previous=now
   }
   return times.sort((a,b)=>a-b)[56]
 })
 console.log(testInfo.project.name,'UI frame p95 (ms)',frames)
 expect(errors).toEqual([])
})
