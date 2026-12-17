// node build.js  -> regenerates the single-file deploy artifacts (worker.js x2, Apps Script Code.gs for #3)
const fs = require('fs');
const tpl = fs.readFileSync(__dirname + '/shared/proxy-template.js', 'utf8');
for (const [dir, file, name] of [['1-resource-governor', 'governor.js', 'Resource Governor Lens'], ['2-behavior-firewall', 'firewall.js', 'Behavior Firewall Lens']]) {
  const src = fs.readFileSync(`${__dirname}/${dir}/${file}`, 'utf8');
  fs.writeFileSync(`${__dirname}/${dir}/worker.js`, tpl.replace('__NAME__', name).replace('__INJECT__', JSON.stringify(src)));
  fs.writeFileSync(`${__dirname}/${dir}/wrangler.toml`, `name = "${dir.replace(/^\d-/, '')}"\nmain = "worker.js"\ncompatibility_date = "2025-01-01"\n\n# Optional: protect your free quota\n# [vars]\n# ACCESS_KEY = "choose-a-long-random-string"\n# CFG = '{"hud":true}'\n`);
}
const t3 = __dirname + '/3-human-attestation';
if (fs.existsSync(t3 + '/apps-script/Code.template.gs')) {
  const client = fs.readFileSync(t3 + '/client.js', 'utf8');
  fs.writeFileSync(t3 + '/apps-script/Code.gs', fs.readFileSync(t3 + '/apps-script/Code.template.gs', 'utf8').replace('__CLIENT_JS__', JSON.stringify(client)));
}
console.log('built');

// Keep the same-origin publisher runtimes used by the root-scoped service worker in sync.
fs.copyFileSync(`${__dirname}/1-resource-governor/governor.js`, `${__dirname}/was-resource-governor.js`);
fs.copyFileSync(`${__dirname}/2-behavior-firewall/firewall.js`, `${__dirname}/was-behavior-firewall.js`);

// Keep the optional browser extension runtime identical to the publisher runtime.
const extensionDir = __dirname + '/6-browser-resource-governor';
if (fs.existsSync(extensionDir)) fs.copyFileSync(__dirname + '/1-resource-governor/governor.js', extensionDir + '/governor.js');
