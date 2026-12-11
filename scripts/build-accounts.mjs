import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { mkdir, copyFile, writeFile, rm, cp } from 'node:fs/promises';
import { supportPageRedirects } from '../lib/routes.mjs';
const output=new URL('../dist-accounts/',import.meta.url);
await rm(output,{recursive:true,force:true});await mkdir(new URL('account/',output),{recursive:true});
for(const file of ['account.html','account.css','projects.html','index.html','music.html','privacy.html','account-navigation.css'])await copyFile(new URL('../'+file,import.meta.url),new URL(file,output));
await copyFile(new URL('../account-privacy.html',import.meta.url),new URL('account/privacy.html',output));
await copyFile(new URL('../assets/broadway-pixels-logo-v2.png',import.meta.url),new URL('account-logo.png',output));
await mkdir(new URL('assets/',output),{recursive:true});
await copyFile(new URL('../assets/fishadise-logo.png',import.meta.url),new URL('assets/fishadise-logo.png',output));
await copyFile(new URL('../content.html',import.meta.url),new URL('videos.html',output));
await cp(new URL('../account/avatars/',import.meta.url),new URL('account/avatars/',output),{recursive:true});
await build({entryPoints:[fileURLToPath(new URL('../account/navigation.mjs',import.meta.url))],outfile:fileURLToPath(new URL('account-navigation.js',output)),bundle:true,format:'esm',minify:true});
await build({entryPoints:[fileURLToPath(new URL('../account/client.mjs',import.meta.url))],outfile:fileURLToPath(new URL('account.js',output)),bundle:true,format:'esm',minify:true,define:{ACCOUNT_EMULATOR:'false'}});
await writeFile(new URL('_headers',output),`/*
  Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; frame-src https://challenges.cloudflare.com https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; style-src 'self'; img-src 'self'; connect-src 'self' https://www.google.com/recaptcha/ https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/account*
  Cache-Control: no-store
  X-Robots-Tag: noindex, nofollow
`);
const redirects = [...supportPageRedirects].map(([from, to]) => `${from} ${to} 308`);
await writeFile(new URL('_redirects', output), redirects.join('\n') + '\n');
console.log('Built account portal.');
