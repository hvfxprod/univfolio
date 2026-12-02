import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount} from './auth.mjs';
import {testDatabase} from './test-database.mjs';
import {openDatabase} from './database.mjs';

test('accounts name and year edits from Studio update the profile and the member job posts', async () => {
  const fixture = await testDatabase(); const db = fixture.db;
  try {
    const id = await createAccount(db, {email: 'member@test.com', password: 'Long-test-password-123', realName: '김예술', studentId: '20260001', department: '영상'});
    const account = async () => (await db.query('SELECT real_name, matriculation_year FROM accounts WHERE id=$1', [id])).rows[0];
    const profile = async () => (await db.query("SELECT data FROM records WHERE kind='profiles' AND id=$1", [id])).rows[0].data;
    const restart = async () => { const reopened = await openDatabase(fixture.url); await reopened.close(); };
    assert.deepEqual(await account(), {real_name: '김예술', matriculation_year: '26학번'}, 'signup fills both columns, year derived from the student ID');
    const typed = await createAccount(db, {email: 'typed@test.com', password: 'Long-test-password-123', realName: '정입학', studentId: 'S-1', department: '음악', matriculationYear: '2019'});
    assert.equal((await db.query("SELECT data->>'matriculationYear' AS y FROM records WHERE kind='profiles' AND id=$1", [typed])).rows[0].y, '19학번', 'a typed signup year is stored as "19학번"');

    await db.query("INSERT INTO records (kind,id,data) VALUES ('jobs','job-1',$1)", [JSON.stringify({id: 'job-1', ownerId: id, postedByAlumni: {name: '김예술', matriculationYear: '26학번', currentPosition: 'PD'}})]);
    await db.query('UPDATE accounts SET real_name=$1, matriculation_year=$2 WHERE id=$3', ['  이서울  ', '2015', id]);
    assert.deepEqual(await account(), {real_name: '이서울', matriculation_year: '15학번'}, 'Studio edits are trimmed and the year normalised');
    const p = await profile();
    assert.equal(p.realName, '이서울'); assert.equal(p.matriculationYear, '15학번');
    const job = (await db.query("SELECT data FROM records WHERE id='job-1'")).rows[0].data;
    assert.deepEqual(job.postedByAlumni, {name: '이서울', matriculationYear: '15학번', currentPosition: 'PD'});

    await db.query("UPDATE accounts SET matriculation_year='16' WHERE id=$1", [id]);
    assert.equal((await profile()).matriculationYear, '16학번', 'editing only the year works');

    await assert.rejects(db.query("UPDATE accounts SET real_name='   ' WHERE id=$1", [id]), /비워 둘 수 없습니다/);
    assert.equal((await profile()).realName, '이서울', 'a rejected edit leaves the profile alone');

    await db.query("UPDATE records SET data=$1 WHERE kind='profiles' AND id=$2", [JSON.stringify({...await profile(), realName: '박동문'}), id]);
    assert.equal((await account()).real_name, '박동문', 'profile writes flow back to accounts');

    await db.query("UPDATE accounts SET matriculation_year='' WHERE id=$1", [id]);
    await restart();
    assert.equal((await account()).matriculation_year, '', 'a cleared year is not re-derived on restart');

    await db.query('ALTER TABLE accounts DISABLE TRIGGER accounts_real_name_sync');
    await db.query("UPDATE accounts SET real_name=NULL, matriculation_year=NULL WHERE id=$1", [id]);
    await db.query('ALTER TABLE accounts ENABLE TRIGGER accounts_real_name_sync');
    await restart();
    assert.deepEqual(await account(), {real_name: '박동문', matriculation_year: '26학번'}, 'startup backfills accounts that never had a year');
  } finally { await fixture.cleanup(); }
});
