/**
 * scripts/sync-gas-ui.js
 * Bundles app/ (including inline base64 official BALSONS logo) into gas/ui_*.html
 * so Apps Script HTML Service renders identically to local static preview.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const appDir = path.join(root, 'app');
const gasDir = path.join(root, 'gas');

const styles = fs.readFileSync(path.join(appDir, 'styles.css'), 'utf8');
const gasApi = fs.readFileSync(path.join(appDir, 'gas-api.js'), 'utf8');
const offlineStore = fs.readFileSync(path.join(appDir, 'offline-store.js'), 'utf8');
const components = fs.readFileSync(path.join(appDir, 'components.js'), 'utf8');
const appJs = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
let indexHtml = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');

// Inline official BALSONS logo PNG for Apps Script HtmlService compatibility
const logoPath = path.join(appDir, 'assets', 'balsons-logo.png');
if (fs.existsSync(logoPath)) {
  const logoDataUri = 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64');
  indexHtml = indexHtml.replace(/\.\/assets\/balsons-logo\.png/g, logoDataUri);
}

fs.writeFileSync(path.join(gasDir, 'ui_styles.html'), '<style>\n' + styles + '\n</style>\n');
fs.writeFileSync(
  path.join(gasDir, 'ui_scripts.html'),
  '<script>\n' + gasApi + '\n</script>\n' +
  '<script>\n' + offlineStore + '\n</script>\n' +
  '<script>\n' + components + '\n</script>\n' +
  '<script>\n' + appJs + '\n</script>\n'
);

indexHtml = indexHtml
  .replace('<link rel="stylesheet" href="./styles.css" />', "<?!= include('ui_styles'); ?>")
  .replace(/<script src="\.\.\/mock\/gas-mock\.js"><\/script>\s*/g, '')
  .replace(/<script src="\.\/gas-api\.js"><\/script>\s*/g, '')
  .replace(/<script src="\.\/offline-store\.js"><\/script>\s*/g, '')
  .replace(/<script src="\.\/components\.js"><\/script>\s*/g, '')
  .replace('<script src="./app.js"></script>', "<?!= include('ui_scripts'); ?>");

fs.writeFileSync(path.join(gasDir, 'ui_index.html'), indexHtml);
console.log('Synced app/ (with official BALSONS logo) -> gas/ui_index.html, ui_styles.html, ui_scripts.html');
