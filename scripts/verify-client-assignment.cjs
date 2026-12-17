const {Client}=require('pg'),assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.CLIENTS_TEST_URL;
if(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw Error("Disposable local Postgres required");
const a=new Client({connectionString:url}),b=new Client({connectionString:url});
let created=false;
const schema='clients_verify_'+Date.now();
const migration=fs.readFileSync('prisma/migrations/20261216120000_client_assignment_terms/migration.sql','utf8');
const verify=fs.readFileSync('prisma/sql/verify-client-terms.sql','utf8');
(async()=>{
 await Promise.all([a.connect(),b.connect()]);
 await a.query('CREATE SCHEMA '+schema);created=true;
 for(const c of [a,b])await c.query('SET search_path TO '+schema);
 await a.query(`CREATE TABLE "ProgressionBusinessClient" ("agencyId" text,"progressionBusinessId" text,"feeModel" jsonb, UNIQUE ("agencyId","progressionBusinessId"));
 CREATE TABLE "PropertyTransaction"(id int PRIMARY KEY,"agencyId" text,"progressionBusinessId" text, address text);
 INSERT INTO "ProgressionBusinessClient" VALUES ('a','x','{"type":"flat","pence":30000}'),('b','x','{"type":"flat","pence":50000}'),('b','y','{"type":"percent","bps":25}');
 INSERT INTO "PropertyTransaction" VALUES (0,'a','x','legacy')`);
 await a.query(migration);await a.query(verify);
 const read=async id=>(await a.query('SELECT "clientFeeTerms" AS terms FROM "PropertyTransaction" WHERE id=$1',[id])).rows[0].terms;
 assert.equal(await read(0),null);
 await a.query(`INSERT INTO "PropertyTransaction" VALUES (1,'a','x','new'), (2,'a',null,'import');
 UPDATE "PropertyTransaction" SET "progressionBusinessId"='x' WHERE id=2`);
 assert.equal((await read(2)).pence,30000);
 await a.query(migration);await a.query(verify);
 await a.query('BEGIN');
 await a.query(`UPDATE "ProgressionBusinessClient" SET "feeModel"='{"type":"flat","pence":40000}' WHERE "agencyId"='a'`);
 const insert=b.query(`INSERT INTO "PropertyTransaction" VALUES (3,'a','x','concurrent')`);
 await new Promise(resolve=>setTimeout(resolve,150));
 const blocked=(await a.query('SELECT cardinality(pg_blocking_pids($1)) AS n',[b.processID])).rows[0].n;
 await a.query("COMMIT");await insert;assert.ok(blocked>0);assert.equal((await read(3)).pence,40000);
 await a.query(`UPDATE "PropertyTransaction" SET "clientFeeTerms"=NULL,address='edited',"agencyId"='a' WHERE id=1`);
 assert.equal((await read(1)).pence,30000);
 await a.query(`UPDATE "PropertyTransaction" SET "agencyId"='b' WHERE id=2`);assert.equal((await read(2)).pence,50000);
 await a.query(`UPDATE "PropertyTransaction" SET "progressionBusinessId"='y' WHERE id=2`);assert.equal((await read(2)).bps,25);
 console.log("PASS migration, repeat install, existing row, insert, import, two reassignments, ordinary edit, concurrent rate and assignment");
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{
 await a.query("ROLLBACK").catch(()=>{});
 await b.end();if(created&&/^clients_verify_[0-9]+$/.test(schema))await a.query("DROP SCHEMA "+schema+" CASCADE");await a.end()
});