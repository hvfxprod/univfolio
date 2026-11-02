import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {openDatabase} from './database.mjs';

export async function testDatabase() {
  if(!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a disposable PostgreSQL server (CREATE DATABASE permission required).');
  const admin=new pg.Client({connectionString:process.env.TEST_DATABASE_URL});
  await admin.connect();
  const name=`univfolio_test_${randomUUID().replaceAll('-','')}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const url=new URL(process.env.TEST_DATABASE_URL);url.pathname=`/${name}`;
  const db=await openDatabase(url.href);
  return {db,url:url.href,async cleanup(){await db.close();await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);await admin.end();}};
}
