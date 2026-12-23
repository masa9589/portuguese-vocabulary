const CACHE_NAME = 'meu-vocab-v07-20261223';
const CORE = ['./','./index.html','./style.css','./app.js','./vocabulary.js','./lessons.js','./grammar.js','./update.js','./audio.js','./manifest.webmanifest','./pwa.js','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE.map(path=>new Request(path,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME&&key.startsWith('meu-vocab-')).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
  // Keep HTML and application assets from the same release cache. A new release
  // is installed atomically by addAll before taking control.
  if(req.mode==='navigate'){
    event.respondWith(caches.open(CACHE_NAME).then(c=>c.match('./index.html')).then(c=>c||fetch(req)));
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(c=>c.match(req)).then(c=>c||fetch(req)));
});
