import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount} from './auth.mjs';
import {testDatabase} from './test-database.mjs';
import {openDatabase} from './database.mjs';

test('accounts.real_name edits from Studio rename the profile and the member job posts', async () => {
  const fixture = await testDatabase(); const db = fixture.db;
  try {
    const id = await createAccount(db, {email: 'member@test.com', password: 'Long-test-password-123', realName: '김예술', studentId: '20260001', department: '영상'});
    const name = async () => (await db.query('SELECT real_name FROM accounts WHERE id=$1', [id])).rows[0].real_name;
    const profileName = async () => (await db.query("SELECT data->>'realName' AS n FROM records WHERE kind='profiles' AND id=$1", [id])).rows[0].n;
    assert.equal(await name(), '김예술', 'signup copies the profile name into accounts');

    await db.query("INSERT INTO records (kind,id,data) VALUES ('jobs','job-1',$1)", [JSON.stringify({id: 'job-1', ownerId: id, postedByAlumni: {name: '김예술'}})]);
    await db.query('UPDATE accounts SET real_name=$1 WHERE id=$2', ['  이서울  ', id]);
    assert.equal(await name(), '이서울', 'Studio edit is trimmed');
    assert.equal(await profileName(), '이서울', 'profile JSON follows the Studio edit');
    assert.equal((await db.query("SELECT data#>>'{postedByAlumni,name}' AS n FROM records WHERE id='job-1'")).rows[0].n, '이서울');

    await assert.rejects(db.query("UPDATE accounts SET real_name='   ' WHERE id=$1", [id]), /비워 둘 수 없습니다/);
    assert.equal(await profileName(), '이서울', 'a rejected edit leaves the profile alone');

    const profile = (await db.query("SELECT data FROM records WHERE kind='profiles' AND id=$1", [id])).rows[0].data;
    await db.query("UPDATE records SET data=$1 WHERE kind='profiles' AND id=$2", [JSON.stringify({...profile, realName: '박동문'}), id]);
    assert.equal(await name(), '박동문', 'profile writes flow back to accounts');

    await db.query("UPDATE records SET data=jsonb_set(data,'{realName}',to_jsonb('최신입'::text)) WHERE kind='profiles' AND id=$1", [id]);
    await db.query('ALTER TABLE accounts DISABLE TRIGGER accounts_real_name_sync');
    await db.query('UPDATE accounts SET real_name=NULL WHERE id=$1', [id]);
    await db.query('ALTER TABLE accounts ENABLE TRIGGER accounts_real_name_sync');
    const reopened = await openDatabase(fixture.url); await reopened.close();
    assert.equal(await name(), '최신입', 'startup backfills missing names from profiles');
  } finally { await fixture.cleanup(); }
});
