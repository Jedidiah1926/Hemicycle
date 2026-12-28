const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const pkg = require('../package.json')
const src = fs.readFileSync(require.resolve('../js/release.js'), 'utf8')
function release(packagedVersion) {
  const window = { hemicycleDesktop: { packagedVersion } }
  vm.runInNewContext(src, { window })
  return window.HemiRelease
}
test('launch target matches the installer and the Hemicycle release feed', () => {
  assert.equal(release().version, pkg.version)
  assert.equal(release().shipping, false)
  assert.equal(pkg.build.publish[0].repo, 'Hemicycle')
  assert.equal(release('1.0.0').label, '1.0')
  assert.equal(release('1.0.0').shipping, true)
})
test('keep patches and prerelease labels visible', () => {
  assert.equal(release('1.0.1').label, '1.0.1')
  assert.equal(release('1.1.0').label, '1.1')
  assert.equal(release('1.1.0-rc.1').shipping, false)
  assert.equal(release('1.1.0-rc.1').label, '1.1.0-rc.1')
})
