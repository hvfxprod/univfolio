import {randomBytes,createHash,createHmac} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';

// Run from repository root. Existing settings and passwords are preserved.
const path='.env';
let text=existsSync(path)?readFileSync(path,'utf8'):'';
const values=Object.fromEntries(text.split(/\r?\n/).filter(line=>/^[A-Z_]+=/.test(line)).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1).replace(/^['"]|['"]$/g,'')];}));
function set(key,value){if(values[key])return values[key];text+=`\n${key}=${value}`;values[key]=value;return value;}
set('POSTGRES_PASSWORD',randomBytes(32).toString('hex'));
set('DB_APP_PASSWORD',randomBytes(32).toString('hex'));
set('PG_META_CRYPTO_KEY',randomBytes(32).toString('hex'));
const jwtSecret=set('STUDIO_JWT_SECRET',randomBytes(32).toString('hex'));
function jwt(role){const content=[{alg:'HS256',typ:'JWT'},{role,iss:'univfolio',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+10*365*86400}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');return `${content}.${createHmac('sha256',jwtSecret).update(content).digest('base64url')}`;}
set('STUDIO_ANON_KEY',jwt('anon'));
set('STUDIO_SERVICE_KEY',jwt('service_role'));
set('STUDIO_BIND','127.0.0.1');
set('STUDIO_PORT','18081');
set('STUDIO_PUBLIC_URL','http://127.0.0.1:18081');
mkdirSync('.secrets',{recursive:true,mode:0o700});
if(!existsSync('.secrets/studio.htpasswd')) {
  // Apache SHA format supported by nginx. The random 256-bit password is not user-chosen.
  const password=randomBytes(32).toString('base64url');
  writeFileSync('.secrets/studio.htpasswd',`admin:{SHA}${createHash('sha1').update(password).digest('base64')}\n`,{mode:0o644});
  writeFileSync('.secrets/studio-credentials.txt',`Username: admin\nPassword: ${password}\n`,{mode:0o600});
}
writeFileSync(path,text.trimEnd()+'\n',{mode:0o600});
console.log('DB settings saved to .env; Studio credentials saved to .secrets/studio-credentials.txt. Set STUDIO_BIND and STUDIO_PUBLIC_URL to your private LAN address before deployment.');
