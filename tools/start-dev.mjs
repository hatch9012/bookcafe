import {spawn} from 'node:child_process'
const args = process.argv.slice(2)
const windows = process.platform === 'win32'
const command = windows ? 'powershell.exe' : process.execPath
// PowerShell File 모드의 배열 바인딩 제한 때문에 추가 인수는 JSON으로 전달한다.
const options = windows ? ['-NoProfile','-ExecutionPolicy','Bypass','-File','tools/bookcafe-key.ps1','-Mode','Serve'] : ['node_modules/vite/bin/vite.js',...args]
const child = spawn(command, options, {stdio:'inherit',env:{...process.env,BOOKCAFE_VITE_ARGS:JSON.stringify(args)}})
child.on('error',()=>{process.exitCode=1})
child.on('exit',(code)=>{process.exitCode=code??1})
