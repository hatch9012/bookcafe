import {defineConfig} from 'vite'
import {labPlugin} from './server/gateway.mjs'
export default defineConfig({root:'client',base:'/bookcafe/site/',plugins:[labPlugin()],build:{outDir:'../site',emptyOutDir:true}})
