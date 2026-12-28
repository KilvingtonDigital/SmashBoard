const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const handlers = {};
const calls = [];
let fail = false;
const router = { use() {}, get(p,h) { handlers['GET '+p]=h }, post(p,h) { handlers['POST '+p]=h }};
const api = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/routes/smsConsent.js'),'utf8'),{
 module:api, require(name) {
  if(name==='express') return {Router:()=>router};
  if(name==='express-rate-limit') return ()=>{};
  if(name==='../config/database') return {query:async (...args)=>{if(fail)throw new Error('db failed');calls.push(args);}};
  throw new Error(name);
 }, console:{error(){}}, Set
});
const input={event:'ot-sloan-2027-04-17',phone:'(919) 555-0100',email:'TEST@example.invalid',version:'check-in-v1-2026-12-28',consent:true};
function response(){return {code:200, status(n){this.code=n;return this;},json(b){this.body=b;return this;}}}
function request(body,origin='https://www.dinksync.app'){return {body,get:()=>origin,is:()=>true}}
test('valid opt-in writes a server-defined audit receipt',async()=>{
 const r=response();await handlers['POST /'](request(input),r); assert.equal(r.code,201);assert.equal(r.body.recorded,true);
 assert.equal(calls.length,1);assert.match(calls[0][0],/INSERT INTO sms_consent_receipts/);
 assert.deepEqual(Array.from(calls[0][1]).slice(0,4),[input.event,'+19195550100','test@example.invalid',input.version]);
 assert.equal(calls[0][1][4],api.exports.CONSENT_TEXT);
});
test('unchecked, wrong event, malformed phone, or stale text version never writes',async()=>{
 for(const patch of [{consent:false},{event:'unknown'},{phone:'123'},{version:'old'}]){
  const r=response();await handlers['POST /'](request({...input,...patch}),r); assert.equal(r.code,400);
 }
 assert.equal(calls.length,1);
});
test('unknown browser origins are rejected',async()=>{
 const r=response();await handlers['POST /'](request(input,'https://elsewhere.example'),r);assert.equal(r.code,403);assert.equal(calls.length,1);
});
test('database error never reports consent recorded',async()=>{
 fail=true;const r=response();await handlers['POST /'](request(input),r);assert.equal(r.code,503);assert.equal(r.body.recorded,undefined);fail=false;
});
test('form copy and saved consent text match exactly, checkbox defaults unchecked',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../public/sms-opt-in.html'),'utf8');
 assert.ok(html.includes(api.exports.CONSENT_TEXT));
 const box=html.match(/<input id="consent"[^>]+>/)[0];assert.ok(!/\bchecked\b/.test(box));
 assert.ok(html.includes('/privacy.html')&&html.includes('/sms-terms.html'));
});
