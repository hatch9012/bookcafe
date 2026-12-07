import {copyFile} from 'node:fs/promises'
await copyFile('site/index.html','index.html')
