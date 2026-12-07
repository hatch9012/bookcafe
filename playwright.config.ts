import {defineConfig,devices} from '@playwright/test'
const baseURL=process.env.CAFE_URL||'http://127.0.0.1:4173/bookcafe/site/'
export default defineConfig({workers:2,use:{baseURL},projects:[
 {name:'small-webkit',use:{...devices['iPhone SE'],viewport:{width:320,height:568}}},
 {name:'iphone-webkit',use:{...devices['iPhone 13']}},
 {name:'android-chromium',use:{...devices['Pixel 7'],defaultBrowserType:'chromium'}}
],webServer:process.env.CAFE_URL?undefined:{command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:baseURL}})
