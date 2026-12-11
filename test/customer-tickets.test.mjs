import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { D1Store } from "../worker/store.mjs";
import { handleRequest } from "../worker/index.mjs";
import { TicketStore } from "../lib/tickets.mjs";
import { firebaseConfig } from "../account/config.mjs";

// Use SQLite transactions and the actual production statements on a preexisting ticket.
async function sqlite(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const migrate = async name => db.exec(await readFile(new URL("../migrations/" + name, import.meta.url), "utf8"));
  await migrate("0001_cloudflare.sql");
  const adapter = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {bind(...values) {
        return {
          first: () => statement.get(...values),
          all: () => ({results: statement.all(...values), success:true}),
          run: () => ({meta:statement.run(...values), success:true}),
          execute: () => statement.columns().length ? {results:statement.all(...values), success:true} : {meta:statement.run(...values), success:true},
        };
      }};
    },
    batch(statements) {
      db.exec("BEGIN");
      try {
        const result = statements.map(statement => statement.execute());
        db.exec("COMMIT");
        return result;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
  const store = new D1Store(adapter);
  const id = "B0000000042";
  await store.recordTicket({ticketId:id,name:"Test",email:"Player@example.test",project:"Projects",topic:"Setup",message:"Please help me with setup."});
  await store.recordReply(id,{message:"Original staff reply"});
  await migrate("0002_customer_tickets.sql");
  return {adapter,store,id};
}

test("a verified account can read its migrated thread, reply once and close it", async t => {
  const {adapter,store,id} = await sqlite(t);
  const origin = "https://broadwaypixels.com";
  let uid = "customer-a", email = "player@example.test", verified = true;
  let googleStatus = 200;
  const lookup = t.mock.method(globalThis,"fetch",async (url, options) => {
    assert.equal(new URL(url).origin, "https://identitytoolkit.googleapis.com");
    assert.ok(JSON.parse(options.body).idToken);
    assert.equal(options.redirect, "manual");
    return Response.json(googleStatus === 200 ? {users:[{localId:uid,email,emailVerified:verified}]} :
      {error:{message:"INVALID_ID_TOKEN"}}, {status:googleStatus});
  });
  const token = () => {
    const claims = {sub:uid,aud:firebaseConfig.projectId, iss:"https://securetoken.google.com/"+firebaseConfig.projectId,
      email,email_verified:verified,auth_time:Math.floor(Date.now()/1000)};
    return "eyJ0eXAiOiJKV1QifQ."+Buffer.from(JSON.stringify(claims)).toString("base64url")+".fixture";
  };
  const call = (path="", body, auth=token(), source=origin) => handleRequest(new Request(origin+"/api/account/tickets"+path, {
    method: body ? "POST":"GET", headers: {Origin:source, "Content-Type":"application/json", ...(auth ? {Authorization:"Bearer "+auth}: {})},
    body:body && JSON.stringify(body),
  }), {DB:adapter});
  assert.equal((await call("",null,null)).status,401);
  verified=false;
  assert.equal((await call()).status,403);
  verified=true;
  googleStatus=400;
  assert.equal((await call()).status,401);
  googleStatus=200;
  const initial = await (await call()).json();
  assert.deepEqual(initial.tickets.map(t=>t.ticketId),[id]);
  assert.equal(initial.nextCursor,null);
  const current = async () => (await (await call("/"+id)).json()).ticket;
  assert.equal((await current()).replies[0].author, "support");
  const reply = {message:"Thanks for the instructions.",requestId:crypto.randomUUID()};
  assert.equal((await call("/"+id+"/reply",reply,token(),"https://unrelated.example")).status,403);
  assert.equal((await call("/"+id+"/reply",reply)).status,200);
  assert.equal((await call("/"+id+"/reply",reply)).status,200);
  assert.equal((await call("/"+id+"/reply",{...reply,message:"Different body"})).status,409);
  assert.deepEqual((await current()).replies.map(r=>r.author),["support","customer"]);
  assert.equal((await store.listTicketReplies(id))[1].message,reply.message);
  assert.equal((await call("/"+id+"/close",{})).status,200);
  assert.equal((await call("/"+id+"/close",{})).status,200);
  assert.equal((await current()).status,"closed");
  assert.equal((await call("/"+id+"/reply",reply)).status,200);
  assert.equal((await call("/"+id+"/reply",{...reply,requestId:crypto.randomUUID()})).status,409);
  uid="different-account";
  assert.deepEqual((await (await call()).json()).tickets,[]);
  assert.equal((await call("/"+id)).status,404);
  assert.equal((await call("/"+id+"/reply",reply)).status,404);
  assert.equal((await call("/"+id+"/close",{})).status,404);
  uid="customer-a"; email="updated@example.test";
  assert.equal((await current()).ticketId,id);
  assert.ok(lookup.mock.callCount()>0);
});

test("stable cursor pages cover tickets with identical creation timestamps", async t => {
  const {store} = await sqlite(t);
  const stamp = new Date("2026-12-09T00:00:00.000Z");
  for (let i=1;i<=32;i++) await store.recordTicket({ticketId:"B"+String(i).padStart(10,"0"),name:"One",email:"first@example.test",project:"Music",topic:"Inquiry",message:"Fixture"},stamp);
  await store.claimTickets({uid:"one",email:"first@example.test"});
  const first=await store.listCustomerTickets("one","","",30);
  const last=first.at(-1);
  const rest=await store.listCustomerTickets("one",last.createdAt,last.ticketId,30);
  assert.equal(rest.length,2);
  assert.equal(new Set([...first,...rest].map(row=>row.ticketId)).size,32);
});

test("the standalone Node server store enforces ticket ownership and retry semantics", async t => {
  const dir=await mkdtemp(join(tmpdir(),"customer-tickets-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=new TicketStore(dir);
  const id="B0000000021";
  await store.record({ticketId:id, email:"Player@example.test", message:"Submission", topic:"Support",project:"Projects"});
  await store.claimTickets({uid:"one",email:"player@example.test"});
  const key=crypto.randomUUID();
  assert.deepEqual(await Promise.all([store.customerReply("one",id,"Reply",key),store.customerReply("one",id,"Reply",key)]),["saved","saved"]);
  assert.equal((await store.customerThread("one",id)).replies.length,1);
  assert.equal(await store.customerReply("one",id,"Changed",key),"conflict");
  await store.claimTickets({uid:"two",email:"player@example.test"});
  assert.equal(await store.customerThread("two",id),null);
  assert.equal(await store.closeCustomerTicket("two",id),false);
  assert.equal(await store.closeCustomerTicket("one",id),true);
  assert.equal(await store.customerReply("one",id,"More",crypto.randomUUID()),"closed");
});
