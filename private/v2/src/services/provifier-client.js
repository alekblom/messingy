const { Provifier } = require('/home/internetieruser/provifier/packages/sdk');
const config = require('../config');

let instance = null;

function getInstance() {
  if (!instance) {
    instance = new Provifier({
      chain: 'sui',
      network: 'testnet',
      privateKey: config.provifier.apiKey,
      packageId: config.sui.blockinityPackageId,
    });
  }
  return instance;
}

async function commitBatch(entries) {
  const pvf = getInstance();
  return pvf.commitBatch({ entries });
}

module.exports = { commitBatch };
